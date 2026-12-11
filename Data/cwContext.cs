using Microsoft.EntityFrameworkCore;
using cw.Models;

public class cwContext : DbContext
{
    public cwContext(DbContextOptions<cwContext> options)
        : base(options)
    {
    }

    protected cwContext(DbContextOptions options)
        : base(options)
    {
    }
    public DbSet<SharedFile> SharedFile { get; set; } = default!;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var file = modelBuilder.Entity<SharedFile>();

        file.ToTable("Files");                                  // tên bảng theo brief
        file.HasIndex(f => f.Code).IsUnique();                  // tra cứu /f/{code}
        file.HasIndex(f => f.ExpiresAt);                        // job dọn file hết hạn
        file.Property(f => f.DownloadCount).HasDefaultValue(0);
        file.Property(f => f.IsDeleted).HasDefaultValue(false);

        // Dữ liệu mẫu: ba trạng thái khác nhau để test được mọi nhánh logic
        if (this is PostgresCwContext) return;

        file.HasData(
            // 1. Ảnh bình thường, còn hạn, không giới hạn lượt tải
            new SharedFile
            {
                Id = 1,
                Code = "demo01",
                OriginalFileName = "anh-mau.png",
                MimeType = "image/png",
                SizeBytes = 204800,
                StoragePath = "uploads/anh-mau.png",
                IsImage = true,
                CreatedAt = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc),
                DownloadCount = 3,
                IsDeleted = false
            },

            // 2. PDF đã hết hạn → GET phải trả 404
            new SharedFile
            {
                Id = 2,
                Code = "demo02",
                OriginalFileName = "tai-lieu.pdf",
                MimeType = "application/pdf",
                SizeBytes = 1048576,
                StoragePath = "uploads/tai-lieu.pdf",
                IsImage = false,
                CreatedAt = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc),
                ExpiresAt = new DateTime(2026, 11, 8, 0, 0, 0, DateTimeKind.Utc),
                DownloadCount = 12,
                IsDeleted = false
            },

            // 3. ZIP đã hết lượt tải (5/5) → GET phải trả 404
            new SharedFile
            {
                Id = 3,
                Code = "demo03",
                OriginalFileName = "ban-ve.zip",
                MimeType = "application/zip",
                SizeBytes = 5242880,
                StoragePath = "uploads/ban-ve.zip",
                IsImage = false,
                CreatedAt = new DateTime(2026, 11, 25, 0, 0, 0, DateTimeKind.Utc),
                MaxDownloads = 5,
                DownloadCount = 5,
                IsDeleted = false
            }
        );
    }
}