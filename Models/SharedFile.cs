using System.ComponentModel.DataAnnotations;

namespace cw.Models
{
    public class SharedFile
    {
        public int Id { get; set; }

        // Mã công khai trên URL: /f/mK3pX
        [Required, MaxLength(12)]
        public string Code { get; set; } = string.Empty;

        [Required, MaxLength(255)]
        public string OriginalFileName { get; set; } = string.Empty;

        [Required, MaxLength(100)]
        public string MimeType { get; set; } = string.Empty;

        public long SizeBytes { get; set; }

        // Đường dẫn file thật: wwwroot/uploads/... hoặc key trên cloud
        [Required, MaxLength(500)]
        public string StoragePath { get; set; } = string.Empty;

        public bool IsImage { get; set; }

        public DateTime CreatedAt { get; set; }
        public DateTime? ExpiresAt { get; set; }

        public int? MaxDownloads { get; set; }
        public int DownloadCount { get; set; }

        // Token trình duyệt, dùng cho trang lịch sử upload
        [MaxLength(100)]
        public string? OwnerToken { get; set; }

        // Distinction: file đặt mật khẩu
        [MaxLength(255)]
        public string? PasswordHash { get; set; }

        // Distinction: thumbnail sinh bằng ImageSharp
        [MaxLength(500)]
        public string? ThumbnailPath { get; set; }

        public int? Width { get; set; }
        public int? Height { get; set; }

        public bool IsDeleted { get; set; }
    }
}