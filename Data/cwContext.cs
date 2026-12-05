using Microsoft.EntityFrameworkCore;
using cw.Models;

public class cwContext(DbContextOptions<cwContext> options) : DbContext(options)
{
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
    }
}