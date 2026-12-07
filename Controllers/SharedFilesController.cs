using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;

using System.Security.Cryptography;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;
using cw.Models;
using cw.DTOs;

namespace cw.Controllers
{
    [Route("files")]
    [ApiController]
    public class SharedFilesController : ControllerBase
    {
        private const long MaxFileSizeBytes = 10 * 1024 * 1024;
        private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

        private readonly PasswordHasher<SharedFile> _passwordHasher = new();

        private readonly cwContext _context;
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<SharedFilesController> _logger;

        public SharedFilesController(
            cwContext context,
            IWebHostEnvironment env,
            ILogger<SharedFilesController> logger)
        {
            _context = context;
            _env = env;
            _logger = logger;
        }

        // GET /files - upload history for the supplied owner token.
        [HttpGet]
        public async Task<ActionResult<IEnumerable<FileResponseDto>>> GetHistory(
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken)
        {
            if (string.IsNullOrWhiteSpace(ownerToken))
            {
                return BadRequest(new { message = "X-Owner-Token header is required." });
            }

            var token = ownerToken.Trim();

            if (token.Length > 100)
            {
                return BadRequest(new
                {
                    message = "Invalid X-Owner-Token."
                });
            }

            var now = DateTime.UtcNow;

            var files = await _context.SharedFile
                .Where(f =>
                    !f.IsDeleted &&
                    f.OwnerToken == token &&
                    (!f.ExpiresAt.HasValue || f.ExpiresAt.Value > now) &&
                    (!f.MaxDownloads.HasValue ||
                        f.DownloadCount < f.MaxDownloads.Value))
                .OrderByDescending(f => f.CreatedAt)
                .ToListAsync();

            return files
                .Where(f => string.Equals(
                    f.OwnerToken, token, StringComparison.Ordinal))
                .Select(FileResponseDto.FromEntity)
                .ToList();
        }

        // GET /files/{code} - file metadata.
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        [HttpGet("{code}")]
        public async Task<ActionResult<FileResponseDto>> GetByCode(string code)
        {
            var file = await FindActiveFileAsync(code);
            if (file == null)
            {
                return NotFound();
            }

            return FileResponseDto.FromEntity(file);
        }

        // POST /files/upload - multipart/form-data upload.
        [HttpPost]
        [HttpPost("upload")]
        [Consumes("multipart/form-data")]
        public async Task<ActionResult<FileResponseDto>> Upload(
            [FromForm] IFormFile file,
            [FromForm] DateTime? expiresAt,
            [FromForm] int? maxDownloads,
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken,
            [FromForm] string? password = null)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest(new { message = "File is required and cannot be empty." });
            }

            if (file.Length > MaxFileSizeBytes)
            {
                return BadRequest(new { message = "File exceeds the 10 MB limit." });
            }

            if (maxDownloads.HasValue && maxDownloads.Value <= 0)
            {
                return BadRequest(new { message = "maxDownloads must be greater than 0." });
            }

            if (password != null &&
                (password.Length < 8 || password.Length > 128))
            {
                return BadRequest(new
                {
                    message = "Password must contain between 8 and 128 characters."
                });
            }

            DateTime? expiresAtUtc = null;
            if (expiresAt.HasValue)
            {
                expiresAtUtc = expiresAt.Value.Kind == DateTimeKind.Unspecified
                    ? DateTime.SpecifyKind(expiresAt.Value, DateTimeKind.Utc)
                    : expiresAt.Value.ToUniversalTime();

                if (expiresAtUtc <= DateTime.UtcNow)
                {
                    return BadRequest(new { message = "expiresAt must be in the future." });
                }
            }

            var normalizedToken = string.IsNullOrWhiteSpace(ownerToken)
                ? null
                : ownerToken.Trim();

            if (normalizedToken != null && normalizedToken.Length > 100)
            {
                return BadRequest(new { message = "X-Owner-Token cannot exceed 100 characters." });
            }

            // Treat both Windows and Unix path separators as separators before taking the name.
            var suppliedFileName = (file.FileName ?? string.Empty).Replace('\\', '/');
            var originalFileName = Path.GetFileName(suppliedFileName);
            if (string.IsNullOrWhiteSpace(originalFileName))
            {
                originalFileName = "unnamed";
            }

            if (originalFileName.Length > 255)
            {
                originalFileName = originalFileName[..255];
            }

            string? detectedImageType;

            await using (var input = file.OpenReadStream())
            {
                detectedImageType = await DetectImageMimeTypeAsync(
                    input, HttpContext.RequestAborted);
            }

            var mimeType = detectedImageType
                ?? "application/octet-stream";

            var isImage = detectedImageType != null;
            var extension = GetSafeExtension(originalFileName);
            var savedFileName = $"{Guid.NewGuid():N}{extension}";
            var storagePath = $"uploads/{savedFileName}";
            var fullPath = ResolveStoragePath(GetWebRootPath(), storagePath);
            var uploadsFolder = Path.GetDirectoryName(fullPath)!;

            Directory.CreateDirectory(uploadsFolder);

            // Generate the code before writing the file so a code-generation failure
            // cannot leave an orphaned physical file.
            var code = await GenerateUniqueCodeAsync();

            try
            {
                await using (var stream = new FileStream(
                    fullPath,
                    FileMode.CreateNew,
                    FileAccess.Write,
                    FileShare.None,
                    bufferSize: 81920,
                    options: FileOptions.Asynchronous))
                {
                    await file.CopyToAsync(stream, HttpContext.RequestAborted);
                    await stream.FlushAsync(HttpContext.RequestAborted);
                }

                var sharedFile = new SharedFile
                {
                    Code = code,
                    OriginalFileName = originalFileName,
                    MimeType = mimeType,
                    SizeBytes = file.Length,
                    StoragePath = storagePath,
                    IsImage = isImage,
                    CreatedAt = DateTime.UtcNow,
                    ExpiresAt = expiresAtUtc,
                    MaxDownloads = maxDownloads,
                    DownloadCount = 0,
                    OwnerToken = normalizedToken,
                    IsDeleted = false
                };

                if (password != null)
                {
                    sharedFile.PasswordHash =
                        _passwordHasher.HashPassword(sharedFile, password);
                }

                _context.SharedFile.Add(sharedFile);
                await _context.SaveChangesAsync(HttpContext.RequestAborted);

                return CreatedAtAction(
                    nameof(GetByCode),
                    new { code = sharedFile.Code },
                    FileResponseDto.FromEntity(sharedFile));
            }
            catch
            {
                // Roll back a partially written file or a file whose DB insert failed.
                // If this cleanup also fails, log it for operational follow-up.
                TryDeletePhysicalFile(fullPath, $"upload rollback for code {code}");
                throw;
            }
        }

        // GET /files/{code}/preview - image preview.
        [EnableRateLimiting("FileAccess")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        [HttpGet("{code}/preview")]
        public async Task<IActionResult> Preview(string code)
        {
            var file = await FindActiveFileAsync(code);
            if (file == null)
            {
                return NotFound();
            }

            if (!file.IsImage)
            {
                return StatusCode(
                    StatusCodes.Status415UnsupportedMediaType,
                    new { message = "Preview is only supported for image files." });
            }

            if (!HasValidFilePassword(file))
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    new
                    {
                        message = "A valid file password is required."
                    });
            }

            if (!TryResolveStoragePath(file.StoragePath, out var fullPath))
            {
                return NotFound();
            }

            try
            {
                _ = System.IO.File.GetAttributes(fullPath);
            }
            catch (FileNotFoundException)
            {
                return NotFound();
            }
            catch (DirectoryNotFoundException)
            {
                return NotFound();
            }

            string? verifiedMimeType;

            try
            {
                await using var input = System.IO.File.OpenRead(fullPath);

                verifiedMimeType = await DetectImageMimeTypeAsync(
                    input, HttpContext.RequestAborted);
            }
            catch (FileNotFoundException)
            {
                return NotFound();
            }
            catch (DirectoryNotFoundException)
            {
                return NotFound();
            }

            if (verifiedMimeType == null)
            {
                return StatusCode(
                    StatusCodes.Status415UnsupportedMediaType,
                    new { message = "Unsupported image format." });
            }

            Response.Headers["X-Content-Type-Options"] = "nosniff";

            return PhysicalFile(fullPath, verifiedMimeType);
        }

        // GET /files/{code}/download - atomic download reservation.
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        [EnableRateLimiting("FileAccess")]
        [HttpGet("{code}/download")]
        public async Task<IActionResult> Download(string code)
        {
            var file = await FindActiveFileAsync(code);

            if (file == null)
            {
                return NotFound();
            }

            if (!HasValidFilePassword(file))
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    new
                    {
                        message = "A valid file password is required."
                    });
            }

            if (!TryResolveStoragePath(file.StoragePath, out var fullPath))
            {
                return NotFound();
            }

            FileStream stream;

            try
            {
                stream = new FileStream(
                    fullPath,
                    FileMode.Open,
                    FileAccess.Read,
                    FileShare.Read | FileShare.Delete,
                    bufferSize: 81920,
                    options: FileOptions.Asynchronous);
            }
            catch (FileNotFoundException)
            {
                return NotFound();
            }
            catch (DirectoryNotFoundException)
            {
                return NotFound();
            }

            try
            {
                var now = DateTime.UtcNow;

                var updated = await _context.SharedFile
                    .Where(f =>
                        f.Id == file.Id &&
                        !f.IsDeleted &&
                        (!f.ExpiresAt.HasValue || f.ExpiresAt.Value > now) &&
                        (!f.MaxDownloads.HasValue ||
                            f.DownloadCount < f.MaxDownloads.Value))
                    .ExecuteUpdateAsync(
                        setters => setters.SetProperty(
                            f => f.DownloadCount,
                            f => f.DownloadCount + 1),
                        HttpContext.RequestAborted);

                if (updated == 0)
                {
                    await stream.DisposeAsync();
                    return NotFound();
                }

                Response.Headers["X-Content-Type-Options"] = "nosniff";

                return File(
                    stream,
                    "application/octet-stream",
                    file.OriginalFileName);
            }
            catch
            {
                await stream.DisposeAsync();
                throw;
            }
        }

        // DELETE /files/{code} - logical delete first, then physical cleanup.
        // IsDeleted also acts as a durable retry marker for the cleanup worker.
        [HttpDelete("{code}")]
        public async Task<IActionResult> Delete(
            string code,
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null)
            {
                return NotFound();
            }

            var token = ownerToken?.Trim();
            if (string.IsNullOrWhiteSpace(file.OwnerToken) || file.OwnerToken != token)
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    new { message = "Invalid or missing X-Owner-Token." });
            }

            // Persist logical deletion before touching the filesystem. If the DB write
            // fails, the physical files remain intact. If file deletion fails, the
            // cleanup service retries because this row remains IsDeleted = true.
            file.IsDeleted = true;
            await _context.SaveChangesAsync();

            var originalDeleted = TryDeleteStoredFile(
                file.StoragePath,
                file.Code,
                "original file",
                isOptional: false);

            var thumbnailDeleted = TryDeleteStoredFile(
                file.ThumbnailPath,
                file.Code,
                "thumbnail",
                isOptional: true);

            if (!originalDeleted || !thumbnailDeleted)
            {
                _logger.LogWarning(
                    "File {Code} was logically deleted, but physical cleanup is pending and will be retried.",
                    file.Code);
            }

            // Preserve the existing API contract: successful logical deletion returns 204.
            return NoContent();
        }

        // --- Helper methods ---

        private bool HasValidFilePassword(SharedFile file)
        {
            if (string.IsNullOrEmpty(file.PasswordHash))
            {
                return true;
            }

            var values = Request.Headers["X-File-Password"];

            if (values.Count != 1)
            {
                return false;
            }

            var encoded = values[0];

            if (string.IsNullOrEmpty(encoded) ||
                encoded.Length > 1024)
            {
                return false;
            }

            try
            {
                var bytes = Convert.FromBase64String(encoded);

                var password = new System.Text.UTF8Encoding(
                    false, true).GetString(bytes);

                if (password.Length < 8 || password.Length > 128)
                {
                    return false;
                }

                var result = _passwordHasher.VerifyHashedPassword(
                    file,
                    file.PasswordHash,
                    password);

                return result != PasswordVerificationResult.Failed;
            }
            catch (FormatException)
            {
                return false;
            }
            catch (System.Text.DecoderFallbackException)
            {
                return false;
            }
        }


        private string GetWebRootPath()
        {
            return _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
        }

        private bool TryResolveStoragePath(string? relativePath, out string fullPath)
        {
            fullPath = string.Empty;

            try
            {
                if (string.IsNullOrWhiteSpace(relativePath))
                {
                    throw new InvalidOperationException("Storage path is empty.");
                }

                fullPath = ResolveStoragePath(GetWebRootPath(), relativePath);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Invalid or unsafe storage path encountered.");
                return false;
            }
        }

        private static string ResolveStoragePath(string webRootPath, string relativePath)
        {
            if (string.IsNullOrWhiteSpace(relativePath) ||
                Path.IsPathRooted(relativePath) ||
                relativePath.Contains(':'))
            {
                throw new InvalidOperationException("Storage path must be a safe relative path.");
            }

            var segments = relativePath.Split(
                new[] { '/', '\\' },
                StringSplitOptions.RemoveEmptyEntries);

            if (segments.Length < 2 ||
                !string.Equals(segments[0], "uploads", StringComparison.Ordinal) ||
                segments.Any(segment => segment is "." or ".."))
            {
                throw new InvalidOperationException("Storage path contains an invalid path segment.");
            }

            var root = Path.GetFullPath(webRootPath);
            var candidate = Path.GetFullPath(Path.Combine(root, Path.Combine(segments)));
            var relativeToRoot = Path.GetRelativePath(root, candidate);

            if (relativeToRoot == ".." ||
                relativeToRoot.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal) ||
                Path.IsPathRooted(relativeToRoot))
            {
                throw new InvalidOperationException("Storage path resolves outside the web root.");
            }

            return candidate;
        }

        private bool TryDeleteStoredFile(
            string? relativePath,
            string code,
            string resourceType,
            bool isOptional)
        {
            if (string.IsNullOrWhiteSpace(relativePath))
            {
                return isOptional;
            }

            if (!TryResolveStoragePath(relativePath, out var fullPath))
            {
                return false;
            }

            return TryDeletePhysicalFile(fullPath, $"{resourceType} for code {code}");
        }

        private bool TryDeletePhysicalFile(string fullPath, string description)
        {
            try
            {
                try
                {
                    _ = System.IO.File.GetAttributes(fullPath);
                }
                catch (FileNotFoundException)
                {
                    return true;
                }
                catch (DirectoryNotFoundException)
                {
                    return true;
                }

                System.IO.File.Delete(fullPath);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Unable to delete {Description} at {Path}.", description, fullPath);
                return false;
            }
        }

        private static async Task<string?> DetectImageMimeTypeAsync(
            Stream stream,
            CancellationToken cancellationToken)
        {
            var header = new byte[12];

            var count = await stream.ReadAtLeastAsync(
                header.AsMemory(),
                header.Length,
                false,
                cancellationToken);

            // JPEG
            if (count >= 3 &&
                header[0] == 0xFF &&
                header[1] == 0xD8 &&
                header[2] == 0xFF)
            {
                return "image/jpeg";
            }

            // PNG
            if (count >= 8 &&
                header[0] == 0x89 &&
                header[1] == 0x50 &&
                header[2] == 0x4E &&
                header[3] == 0x47 &&
                header[4] == 0x0D &&
                header[5] == 0x0A &&
                header[6] == 0x1A &&
                header[7] == 0x0A)
            {
                return "image/png";
            }

            // GIF87a and GIF89a
            if (count >= 6)
            {
                var signature = System.Text.Encoding.ASCII
                    .GetString(header, 0, 6);

                if (signature == "GIF87a" ||
                    signature == "GIF89a")
                {
                    return "image/gif";
                }
            }

            // WebP
            if (count >= 12 &&
                System.Text.Encoding.ASCII
                    .GetString(header, 0, 4) == "RIFF" &&
                System.Text.Encoding.ASCII
                    .GetString(header, 8, 4) == "WEBP")
            {
                return "image/webp";
            }

            return null;
        }

        private static string GetSafeExtension(string fileName)
        {
            var extension = Path.GetExtension(fileName);
            if (string.IsNullOrEmpty(extension) || extension.Length > 16)
            {
                return string.Empty;
            }

            if (extension.Skip(1).Any(character => !char.IsAsciiLetterOrDigit(character)))
            {
                return string.Empty;
            }

            return extension.ToLowerInvariant();
        }

        private async Task<SharedFile?> FindActiveFileAsync(string code)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null)
            {
                return null;
            }

            if (file.ExpiresAt.HasValue && file.ExpiresAt.Value <= DateTime.UtcNow)
            {
                return null;
            }

            if (file.MaxDownloads.HasValue && file.DownloadCount >= file.MaxDownloads.Value)
            {
                return null;
            }

            return file;
        }

        private async Task<string> GenerateUniqueCodeAsync(int length = 8)
        {
            string code;
            do
            {
                code = RandomNumberGenerator.GetString(CodeAlphabet, length);
            }
            while (await _context.SharedFile.AnyAsync(f => f.Code == code));

            return code;
        }
    }
}
