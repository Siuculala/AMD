using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using cw.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("cwContext")
    ?? throw new InvalidOperationException("Connection string 'cwContext' not found.");

builder.Services.AddDbContext<cwContext>(options => options.UseSqlServer(connectionString));

// 1. rules CORS allow web to React (localhost:5173) get in
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .WithExposedHeaders("Content-Disposition");
    });
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode =
        StatusCodes.Status429TooManyRequests;

    options.AddPolicy("FileAccess", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 60,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddSingleton<IFileStorageService>(services =>
{
    var configuration =
        services.GetRequiredService<IConfiguration>();

    var environment =
        services.GetRequiredService<IWebHostEnvironment>();

    var provider =
        configuration["Storage:Provider"] ?? "Local";

    return provider.ToLowerInvariant() switch
    {
        "local" => new LocalFileStorageService(environment),
        "azure" => new AzureFileStorageService(
            environment, configuration),
        _ => throw new InvalidOperationException(
            $"Unsupported storage provider: {provider}")
    };
});
builder.Services.AddHostedService<ExpiredFileCleanupService>();

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();

    var database = scope.ServiceProvider
        .GetRequiredService<cwContext>();

    await database.Database.MigrateAsync();
}

// open swagger UI
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "File Sharing API v1");
    });
}

app.UseRouting();

app.UseCors("AllowFrontend");

app.UseRateLimiter();

if (!(app.Environment.IsDevelopment() &&
      app.Configuration.GetValue<bool>("Hosting:AllowLocalHttp")))
{
    app.UseHttpsRedirection();
}

app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program { }
