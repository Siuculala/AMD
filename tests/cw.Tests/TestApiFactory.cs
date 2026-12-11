using cw.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

namespace cw.Tests;

public sealed class TestApiFactory : WebApplicationFactory<Program>
{
    public string TestRoot { get; } = Path.Combine(
        Path.GetTempPath(),
        "AMD-IntegrationTests",
        Guid.NewGuid().ToString("N"));

    public TestApiFactory()
    {
        Directory.CreateDirectory(TestRoot);
    }

    protected override void ConfigureWebHost(
        IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");

        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<cwContext>();

            services.RemoveAll<DbContextOptions<cwContext>>();

            services.RemoveAll<
                IDbContextOptionsConfiguration<cwContext>>();

            services.AddDbContext<cwContext>(options =>
                options.UseSqlite(
                    $"Data Source={Path.Combine(TestRoot, "test.db")}"));

            var cleanupServices = services
                .Where(service =>
                    service.ServiceType == typeof(IHostedService) &&
                    service.ImplementationType ==
                        typeof(ExpiredFileCleanupService))
                .ToList();

            foreach (var service in cleanupServices)
            {
                services.Remove(service);
            }
        });
    }

    public HttpClient CreateTestClient()
    {
        var client = CreateClient(
            new WebApplicationFactoryClientOptions
            {
                BaseAddress = new Uri("https://localhost"),
                AllowAutoRedirect = false
            });

        var environment = Services
            .GetRequiredService<IWebHostEnvironment>();

        environment.WebRootPath = TestRoot;

        using var scope = Services.CreateScope();

        var database = scope.ServiceProvider
            .GetRequiredService<cwContext>();

        if (!database.Database.IsSqlite())
        {
            throw new InvalidOperationException(
                "Integration tests must use SQLite.");
        }

        database.Database.EnsureCreated();

        return client;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);

        if (disposing && Directory.Exists(TestRoot))
        {
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            Directory.Delete(TestRoot, true);
        }
    }
}