using cw.Models;

namespace cw.DTOs
{
    public class FileResponseDto
    {
        public int Id { get; set; }
        public string Code { get; set; } = string.Empty;
        public string OriginalFileName { get; set; } = string.Empty;
        public string MimeType { get; set; } = string.Empty;
        public long SizeBytes { get; set; }
        public bool IsImage { get; set; }
        public bool IsPasswordProtected { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ExpiresAt { get; set; }
        public int? MaxDownloads { get; set; }
        public int DownloadCount { get; set; }

        public static FileResponseDto FromEntity(SharedFile file)
        {
            return new FileResponseDto
            {
                Id = file.Id,
                Code = file.Code,
                OriginalFileName = file.OriginalFileName,
                MimeType = file.MimeType,
                SizeBytes = file.SizeBytes,
                IsImage = file.IsImage,
                IsPasswordProtected = !string.IsNullOrEmpty(file.PasswordHash),
                CreatedAt = file.CreatedAt,
                ExpiresAt = file.ExpiresAt,
                MaxDownloads = file.MaxDownloads,
                DownloadCount = file.DownloadCount
            };
        }
    }
}