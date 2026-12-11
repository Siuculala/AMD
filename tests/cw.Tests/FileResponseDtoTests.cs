using System.Text.Json;
using cw.DTOs;
using cw.Models;

namespace cw.Tests;

public class FileResponseDtoTests
{
    [Fact]
    public void FromEntity_MapsPublicMetadataCorrectly()
    {
        var created = new DateTime(
            2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);

        var file = new SharedFile
        {
            Id = 100,
            Code = "testcode",
            OriginalFileName = "sample.png",
            MimeType = "image/png",
            SizeBytes = 2048,
            IsImage = true,
            CreatedAt = created,
            ExpiresAt = created.AddHours(24),
            MaxDownloads = 10,
            DownloadCount = 3
        };

        var dto = FileResponseDto.FromEntity(file);

        Assert.Equal(file.Id, dto.Id);
        Assert.Equal(file.Code, dto.Code);
        Assert.Equal(file.OriginalFileName, dto.OriginalFileName);
        Assert.Equal(file.MimeType, dto.MimeType);
        Assert.Equal(file.SizeBytes, dto.SizeBytes);
        Assert.Equal(file.IsImage, dto.IsImage);
        Assert.Equal(file.CreatedAt, dto.CreatedAt);
        Assert.Equal(file.ExpiresAt, dto.ExpiresAt);
        Assert.Equal(file.MaxDownloads, dto.MaxDownloads);
        Assert.Equal(file.DownloadCount, dto.DownloadCount);
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData("example-password-hash", true)]
    public void FromEntity_MapsPasswordProtectionFlag(
        string? hash,
        bool expected)
    {
        var file = new SharedFile
        {
            PasswordHash = hash
        };

        var dto = FileResponseDto.FromEntity(file);

        Assert.Equal(expected, dto.IsPasswordProtected);
    }

    [Fact]
    public void SerializedDto_DoesNotExposeSensitiveFields()
    {
        var file = new SharedFile
        {
            Code = "testcode",
            OwnerToken = "private-owner-token",
            PasswordHash = "private-password-hash",
            StoragePath = "uploads/private-file.bin",
            ThumbnailPath = "uploads/private-thumbnail.png",
            IsDeleted = false
        };

        var dto = FileResponseDto.FromEntity(file);

        var json = JsonSerializer.Serialize(
            dto,
            new JsonSerializerOptions(JsonSerializerDefaults.Web));

        using var document = JsonDocument.Parse(json);

        var root = document.RootElement;

        Assert.False(root.TryGetProperty("ownerToken", out _));
        Assert.False(root.TryGetProperty("passwordHash", out _));
        Assert.False(root.TryGetProperty("password", out _));
        Assert.False(root.TryGetProperty("storagePath", out _));
        Assert.False(root.TryGetProperty("thumbnailPath", out _));
        Assert.False(root.TryGetProperty("isDeleted", out _));

        Assert.True(
            root.GetProperty("isPasswordProtected").GetBoolean());
    }
}