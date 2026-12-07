using Microsoft.EntityFrameworkCore;
using cw.Models;

namespace cw.Services
{
    public class ExpiredFileCleanupService : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<ExpiredFileCleanupService> _logger;
        private readonly IWebHostEnvironment _env;

        public ExpiredFileCleanupService(
            IServiceScopeFactory scopeFactory,
            ILogger<ExpiredFileCleanupService> logger,
            IWebHostEnvironment env)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
            _env = env;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            // Keep the short development interval for verification; production runs daily.
            var interval = _env.IsDevelopment()
                ? TimeSpan.FromMinutes(1)
                : TimeSpan.FromHours(24);

            _logger.LogInformation(
                "Cleanup service started. Interval: {Interval}",
                interval);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await CleanupAsync(stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    // Keep the hosted service alive; a later cycle can retry the work.
                    _logger.LogError(ex, "An error occurred while cleaning up stored files.");
                }

                try
                {
                    await Task.Delay(interval, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
            }
        }

        private async Task CleanupAsync(CancellationToken cancellationToken)
        {
            // BackgroundService is singleton while DbContext is scoped.
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<cwContext>();
            var now = DateTime.UtcNow;

            // Include already soft-deleted rows. They are the durable retry queue for
            // physical file/thumbnail deletion failures from the API or an earlier cycle.
            var filesToClean = await db.SharedFile
                .Where(file =>
                    file.IsDeleted ||
                    (file.ExpiresAt != null && file.ExpiresAt <= now) ||
                    (file.MaxDownloads != null && file.DownloadCount >= file.MaxDownloads))
                .ToListAsync(cancellationToken);

            if (filesToClean.Count == 0)
            {
                _logger.LogInformation("No expired or pending-deletion files were found.");
                return;
            }

            // Persist logical deletion before deleting any physical resource. If this
            // database operation fails, no physical files are touched in this cycle.
            var newlyMarkedCount = 0;
            foreach (var file in filesToClean)
            {
                if (!file.IsDeleted)
                {
                    file.IsDeleted = true;
                    newlyMarkedCount++;
                }
            }

            if (newlyMarkedCount > 0)
            {
                await db.SaveChangesAsync(cancellationToken);
            }

            var completedCount = 0;
            var pendingCount = 0;

            foreach (var file in filesToClean)
            {
                cancellationToken.ThrowIfCancellationRequested();

                var originalDeleted = TryDeleteStoredFile(
                    file.StoragePath,
                    file.Id,
                    "original file",
                    isOptional: false,
                    out var originalRemovedNow);

                var thumbnailDeleted = TryDeleteStoredFile(
                    file.ThumbnailPath,
                    file.Id,
                    "thumbnail",
                    isOptional: true,
                    out var thumbnailRemovedNow);

                if (originalDeleted && thumbnailDeleted)
                {
                    if (originalRemovedNow || thumbnailRemovedNow)
                    {
                        completedCount++;
                    }
                }
                else
                {
                    // Keep IsDeleted=true. The next cycle will retry both resources.
                    pendingCount++;
                }
            }

            if (newlyMarkedCount > 0 || completedCount > 0)
            {
                _logger.LogInformation(
                    "Cleanup cycle completed. Newly marked: {NewlyMarked}; resources cleaned or already absent: {Completed}.",
                    newlyMarkedCount,
                    completedCount);
            }

            if (pendingCount > 0)
            {
                _logger.LogWarning(
                    "Physical cleanup is still pending for {Count} file record(s). They will be retried in the next cycle.",
                    pendingCount);
            }
        }

        private bool TryDeleteStoredFile(
            string? relativePath,
            int fileId,
            string resourceType,
            bool isOptional,
            out bool removedNow)
        {
            removedNow = false;

            if (string.IsNullOrWhiteSpace(relativePath))
            {
                if (isOptional)
                {
                    return true;
                }

                _logger.LogWarning(
                    "File record {FileId} has an empty storage path; physical cleanup cannot be completed.",
                    fileId);
                return false;
            }

            try
            {
                var fullPath = ResolveStoragePath(GetWebRootPath(), relativePath);

                try
                {
                    _ = File.GetAttributes(fullPath);
                }
                catch (FileNotFoundException)
                {
                    return true;
                }
                catch (DirectoryNotFoundException)
                {
                    return true;
                }

                File.Delete(fullPath);
                removedNow = true;
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(
                    ex,
                    "Unable to delete {ResourceType} for file record {FileId}. Cleanup will be retried.",
                    resourceType,
                    fileId);
                return false;
            }
        }

        private string GetWebRootPath()
        {
            return _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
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
    }
}
