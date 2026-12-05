using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace cw.Migrations
{
    /// <inheritdoc />
    public partial class SeedDemoData : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "Files",
                columns: new[] { "Id", "Code", "CreatedAt", "DownloadCount", "ExpiresAt", "Height", "IsImage", "MaxDownloads", "MimeType", "OriginalFileName", "OwnerToken", "PasswordHash", "SizeBytes", "StoragePath", "ThumbnailPath", "Width" },
                values: new object[,]
                {
                    { 1, "demo01", new DateTime(2026, 12, 1, 0, 0, 0, 0, DateTimeKind.Utc), 3, null, null, true, null, "image/png", "anh-mau.png", null, null, 204800L, "uploads/anh-mau.png", null, null },
                    { 2, "demo02", new DateTime(2026, 11, 1, 0, 0, 0, 0, DateTimeKind.Utc), 12, new DateTime(2026, 11, 8, 0, 0, 0, 0, DateTimeKind.Utc), null, false, null, "application/pdf", "tai-lieu.pdf", null, null, 1048576L, "uploads/tai-lieu.pdf", null, null },
                    { 3, "demo03", new DateTime(2026, 11, 25, 0, 0, 0, 0, DateTimeKind.Utc), 5, null, null, false, 5, "application/zip", "ban-ve.zip", null, null, 5242880L, "uploads/ban-ve.zip", null, null }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "Files",
                keyColumn: "Id",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "Files",
                keyColumn: "Id",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "Files",
                keyColumn: "Id",
                keyValue: 3);
        }
    }
}
