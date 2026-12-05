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
            // Dev: 1 phút cho dễ quan sát. Thật: 24 giờ như brief yêu cầu
            var interval = _env.IsDevelopment()
                ? TimeSpan.FromMinutes(1)
                : TimeSpan.FromHours(24);

            _logger.LogInformation(
                "Cleanup service khởi động, chạy mỗi {Interval}", interval);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await CleanupAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    // Nuốt lỗi để job không chết hẳn, lần sau vẫn chạy tiếp
                    _logger.LogError(ex, "Lỗi khi dọn file hết hạn");
                }

                try
                {
                    await Task.Delay(interval, stoppingToken);
                }
                catch (TaskCanceledException)
                {
                    break;   // app đang tắt, thoát êm
                }
            }
        }

        private async Task CleanupAsync(CancellationToken ct)
        {
            // BackgroundService là singleton, DbContext là scoped
            // → bắt buộc tạo scope riêng cho mỗi lần chạy
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<cwContext>();

            var now = DateTime.UtcNow;

            var expired = await db.SharedFile
                .Where(f => !f.IsDeleted &&
                       ((f.ExpiresAt != null && f.ExpiresAt < now) ||
                        (f.MaxDownloads != null && f.DownloadCount >= f.MaxDownloads)))
                .ToListAsync(ct);

            if (expired.Count == 0)
            {
                _logger.LogInformation("Không có file nào hết hạn");
                return;
            }

            var root = _env.WebRootPath
                ?? Path.Combine(_env.ContentRootPath, "wwwroot");

            foreach (var f in expired)
            {
                // Xóa file vật lý TRƯỚC, đánh dấu database SAU
                var path = Path.Combine(root, f.StoragePath);
                if (File.Exists(path))
                {
                    try
                    {
                        File.Delete(path);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Không xóa được file {Path}", path);
                    }
                }

                f.IsDeleted = true;
            }

            await db.SaveChangesAsync(ct);
            _logger.LogInformation("Đã dọn {Count} file hết hạn", expired.Count);
        }
    }
}