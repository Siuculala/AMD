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
        private const long MaxFileSizeBytes = 25 * 1024 * 1024; // limit 25 MB
        private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

        private readonly cwContext _context;
        private readonly IWebHostEnvironment _env;

        public SharedFilesController(cwContext context, IWebHostEnvironment env)
        {
            _context = context;
            _env = env;
        }

        // 1. GET /files (History — restrict to send X-Owner-Token)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<FileResponseDto>>> GetHistory(
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken)
        {
            if (string.IsNullOrWhiteSpace(ownerToken))
                return BadRequest(new { message = "X-Owner-Token header is required." });

            var token = ownerToken.Trim();

            var files = await _context.SharedFile
                .Where(f => !f.IsDeleted && f.OwnerToken == token)
                .OrderByDescending(f => f.CreatedAt)
                .ToListAsync();

            return files.Select(FileResponseDto.FromEntity).ToList();
        }

        // 2. GET /files/{code} (Metadata)
        [HttpGet("{code}")]
        public async Task<ActionResult<FileResponseDto>> GetByCode(string code)
        {
            var file = await FindActiveFileAsync(code);
            if (file == null) return NotFound();

            return FileResponseDto.FromEntity(file);
        }

        // 3. POST /files/upload (Upload multipart/form-data)
        [HttpPost("upload")]
        [Consumes("multipart/form-data")]
        public async Task<ActionResult<FileResponseDto>> Upload(
            IFormFile file,
            [FromForm] DateTime? expiresAt,
            [FromForm] int? maxDownloads,
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "File is required and cannot be empty." });

            if (file.Length > MaxFileSizeBytes)
                return BadRequest(new { message = "File exceeds the 25 MB limit." });

            if (maxDownloads.HasValue && maxDownloads.Value <= 0)
                return BadRequest(new { message = "maxDownloads must be greater than 0." });

            DateTime? expiresAtUtc = null;
            if (expiresAt.HasValue)
            {
                expiresAtUtc = expiresAt.Value.Kind == DateTimeKind.Unspecified
                    ? DateTime.SpecifyKind(expiresAt.Value, DateTimeKind.Utc)
                    : expiresAt.Value.ToUniversalTime();

                if (expiresAtUtc <= DateTime.UtcNow)
                    return BadRequest(new { message = "expiresAt must be in the future." });
            }

            var normalizedToken = string.IsNullOrWhiteSpace(ownerToken) ? null : ownerToken.Trim();
            if (normalizedToken != null && normalizedToken.Length > 100)
                return BadRequest(new { message = "X-Owner-Token cannot exceed 100 characters." });


            var originalFileName = Path.GetFileName(file.FileName);
            if (string.IsNullOrWhiteSpace(originalFileName)) originalFileName = "unnamed";
            if (originalFileName.Length > 255) originalFileName = originalFileName[..255];

            var mimeType = string.IsNullOrWhiteSpace(file.ContentType)
                ? "application/octet-stream"
                : file.ContentType;
            if (mimeType.Length > 100) mimeType = mimeType[..100];

            var isImage = mimeType.StartsWith("image/", StringComparison.OrdinalIgnoreCase);

            var uploadsFolder = Path.Combine(GetWebRootPath(), "uploads");
            Directory.CreateDirectory(uploadsFolder);

            var extension = Path.GetExtension(originalFileName);
            var savedFileName = $"{Guid.NewGuid():N}{extension}";
            var fullPath = Path.Combine(uploadsFolder, savedFileName);

            await using (var stream = new FileStream(fullPath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var sharedFile = new SharedFile
            {
                Code = await GenerateUniqueCodeAsync(),
                OriginalFileName = originalFileName,
                MimeType = mimeType,
                SizeBytes = file.Length,
                StoragePath = $"uploads/{savedFileName}", 
                IsImage = isImage,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = expiresAtUtc,
                MaxDownloads = maxDownloads,
                DownloadCount = 0,
                OwnerToken = normalizedToken,
                IsDeleted = false
            };

            _context.SharedFile.Add(sharedFile);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch
            {
                if (System.IO.File.Exists(fullPath))
                    System.IO.File.Delete(fullPath);
                throw;
            }

            var dto = FileResponseDto.FromEntity(sharedFile);
            return CreatedAtAction(nameof(GetByCode), new { code = sharedFile.Code }, dto);
        }

        // 4. GET /files/{code}/preview preview
        [HttpGet("{code}/preview")]
        public async Task<IActionResult> Preview(string code)
        {
            // check if file still exist, expired yet and didn't max the quota
            var file = await FindActiveFileAsync(code);
            if (file == null) return NotFound();

            // allow only picture
            if (!file.IsImage)
                return StatusCode(StatusCodes.Status415UnsupportedMediaType,
                    new { message = "Preview is only supported for image files." });

            var fullPath = Path.Combine(GetWebRootPath(), file.StoragePath);
            if (!System.IO.File.Exists(fullPath)) return NotFound();

            return PhysicalFile(fullPath, file.MimeType);
        }
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        // 5. GET /files/{code}/download + DownloadCount
        [HttpGet("{code}/download")]
        public async Task<IActionResult> Download(string code)
        {
            var file = await FindActiveFileAsync(code);
            if (file == null) return NotFound();

            var fullPath = Path.Combine(GetWebRootPath(), file.StoragePath);
            if (!System.IO.File.Exists(fullPath)) return NotFound();

            // check if file's exist the increase downloaded
            file.DownloadCount++;
            await _context.SaveChangesAsync();

            return PhysicalFile(fullPath, file.MimeType, file.OriginalFileName);
        }

        // 6. DELETE /files/{code} (Soft Delete — check X-Owner-Token)
        [HttpDelete("{code}")]
        public async Task<IActionResult> Delete(
            string code,
            [FromHeader(Name = "X-Owner-Token")] string? ownerToken)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null) return NotFound();

            var token = ownerToken?.Trim();
            if (string.IsNullOrWhiteSpace(file.OwnerToken) || file.OwnerToken != token)
            {
                return StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Invalid or missing X-Owner-Token." });
            }

            var fullPath = Path.Combine(GetWebRootPath(), file.StoragePath);
            if (System.IO.File.Exists(fullPath))
            {
                System.IO.File.Delete(fullPath);
            }


            file.IsDeleted = true;
            await _context.SaveChangesAsync();

            return NoContent();
        }

        // store POST /files old for test cw.http of Hùng (201 / 409) still working
        [HttpPost]
        public async Task<ActionResult<FileResponseDto>> Create(SharedFile sharedfile)
        {
            if (await _context.SharedFile.AnyAsync(f => f.Code == sharedfile.Code))
                return Conflict(new { message = $"Code '{sharedfile.Code}' already exists." });

            sharedfile.CreatedAt = DateTime.UtcNow;
            sharedfile.DownloadCount = 0;
            sharedfile.IsDeleted = false;

            _context.SharedFile.Add(sharedfile);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is SqlException { Number: 2601 or 2627 })
            {
                return Conflict(new { message = $"Code '{sharedfile.Code}' already exists." });
            }

            return CreatedAtAction(nameof(GetByCode), new { code = sharedfile.Code }, FileResponseDto.FromEntity(sharedfile));
        }

        // --- Helper Methods  ---

        private string GetWebRootPath()
        {
            return _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
        }

        private async Task<SharedFile?> FindActiveFileAsync(string code)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null) return null;
            if (file.ExpiresAt.HasValue && file.ExpiresAt.Value < DateTime.UtcNow) return null;
            if (file.MaxDownloads.HasValue && file.DownloadCount >= file.MaxDownloads.Value) return null;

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