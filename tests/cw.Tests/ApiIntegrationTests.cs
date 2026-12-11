using System.Net;
using System.Net.Http.Json;
using System.Text;
using cw.DTOs;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace cw.Tests;

public class ApiIntegrationTests : IDisposable
{
    private readonly TestApiFactory _factory = new();
    private readonly HttpClient _client;

    private const string Owner = "integration-test-owner";
    private const string Password = "SecurePassword2026";

    public ApiIntegrationTests()
    {
        _client = _factory.CreateTestClient();
    }

    private async Task<FileResponseDto> UploadAsync(
        string endpoint = "/files/upload",
        string? password = null,
        int? maxDownloads = null,
        bool image = false)
    {
        using var form = new MultipartFormDataContent();

        var bytes = image
            ? Convert.FromBase64String(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=")
            : Encoding.UTF8.GetBytes("AMD integration test");

        form.Add(
            new ByteArrayContent(bytes),
            "file",
            image ? "sample.png" : "sample.txt");

        if (password != null)
        {
            form.Add(new StringContent(password), "password");
        }

        if (maxDownloads.HasValue)
        {
            form.Add(
                new StringContent(maxDownloads.Value.ToString()),
                "maxDownloads");
        }

        using var request = new HttpRequestMessage(
            HttpMethod.Post, endpoint);

        request.Headers.Add("X-Owner-Token", Owner);
        request.Content = form;

        using var response = await _client.SendAsync(request);

        Assert.Equal(
            HttpStatusCode.Created,
            response.StatusCode);

        var dto = await response.Content
            .ReadFromJsonAsync<FileResponseDto>();

        return Assert.IsType<FileResponseDto>(dto);
    }

    private async Task<HttpResponseMessage> SendAsync(
        HttpMethod method,
        string path,
        string? owner = null,
        string? password = null)
    {
        using var request = new HttpRequestMessage(method, path);

        if (owner != null)
        {
            request.Headers.Add("X-Owner-Token", owner);
        }

        if (password != null)
        {
            request.Headers.Add(
                "X-File-Password",
                Convert.ToBase64String(
                    Encoding.UTF8.GetBytes(password)));
        }

        return await _client.SendAsync(request);
    }

    [Theory]
    [InlineData("/files")]
    [InlineData("/files/upload")]
    public async Task PublicFile_CompleteLifecycle(
        string endpoint)
    {
        var file = await UploadAsync(endpoint);

        Assert.False(file.IsPasswordProtected);
        Assert.False(file.IsImage);

        var metadata = await _client
            .GetFromJsonAsync<FileResponseDto>(
                $"/files/{file.Code}");

        Assert.NotNull(metadata);
        Assert.Equal(file.Code, metadata.Code);

        using var preview = await _client.GetAsync(
            $"/files/{file.Code}/preview");

        Assert.Equal(
            HttpStatusCode.UnsupportedMediaType,
            preview.StatusCode);

        using var download = await _client.GetAsync(
            $"/files/{file.Code}/download");

        Assert.Equal(
            HttpStatusCode.OK,
            download.StatusCode);

        Assert.Equal(
            "AMD integration test",
            await download.Content.ReadAsStringAsync());

        Assert.Equal(
            "attachment",
            download.Content.Headers
                .ContentDisposition?.DispositionType);

        using var history = await SendAsync(
            HttpMethod.Get, "/files", Owner);

        var records = await history.Content
            .ReadFromJsonAsync<List<FileResponseDto>>();

        var record = Assert.Single(records!);

        Assert.Equal(file.Code, record.Code);
        Assert.Equal(1, record.DownloadCount);

        using var wrongHistory = await SendAsync(
            HttpMethod.Get,
            "/files",
            Owner.ToUpperInvariant());

        var wrongRecords = await wrongHistory.Content
            .ReadFromJsonAsync<List<FileResponseDto>>();

        Assert.Empty(wrongRecords!);

        using var forbidden = await SendAsync(
            HttpMethod.Delete,
            $"/files/{file.Code}",
            "wrong-owner");

        Assert.Equal(
            HttpStatusCode.Forbidden,
            forbidden.StatusCode);

        using var deleted = await SendAsync(
            HttpMethod.Delete,
            $"/files/{file.Code}",
            Owner);

        Assert.Equal(
            HttpStatusCode.NoContent,
            deleted.StatusCode);

        using var missing = await _client.GetAsync(
            $"/files/{file.Code}");

        Assert.Equal(
            HttpStatusCode.NotFound,
            missing.StatusCode);

        Assert.Empty(Directory.GetFiles(
            Path.Combine(_factory.TestRoot, "uploads")));
    }

    [Fact]
    public async Task ProtectedFile_RequiresCorrectPassword()
    {
        var file = await UploadAsync(
            password: Password,
            maxDownloads: 3,
            image: true);

        Assert.True(file.IsPasswordProtected);
        Assert.True(file.IsImage);

        using (var scope = _factory.Services.CreateScope())
        {
            var database = scope.ServiceProvider
                .GetRequiredService<cwContext>();

            var entity = await database.SharedFile
                .SingleAsync(f => f.Code == file.Code);

            Assert.NotNull(entity.PasswordHash);
            Assert.NotEqual(Password, entity.PasswordHash);
        }

        using var missingPassword = await _client.GetAsync(
            $"/files/{file.Code}/preview");

        Assert.Equal(
            HttpStatusCode.Forbidden,
            missingPassword.StatusCode);

        using var wrongPassword = await SendAsync(
            HttpMethod.Get,
            $"/files/{file.Code}/download",
            password: "WrongPassword123");

        Assert.Equal(
            HttpStatusCode.Forbidden,
            wrongPassword.StatusCode);

        var before = await _client
            .GetFromJsonAsync<FileResponseDto>(
                $"/files/{file.Code}");

        Assert.Equal(0, before!.DownloadCount);

        using var preview = await SendAsync(
            HttpMethod.Get,
            $"/files/{file.Code}/preview",
            password: Password);

        Assert.Equal(
            HttpStatusCode.OK,
            preview.StatusCode);

        Assert.Equal(
            "image/png",
            preview.Content.Headers.ContentType?.MediaType);

        using var download = await SendAsync(
            HttpMethod.Get,
            $"/files/{file.Code}/download",
            password: Password);

        Assert.Equal(
            HttpStatusCode.OK,
            download.StatusCode);

        var after = await _client
            .GetFromJsonAsync<FileResponseDto>(
                $"/files/{file.Code}");

        Assert.Equal(1, after!.DownloadCount);
    }

    [Fact]
    public async Task DownloadLimit_BlocksAdditionalRequests()
    {
        var file = await UploadAsync(maxDownloads: 2);

        for (var i = 0; i < 2; i++)
        {
            using var allowed = await _client.GetAsync(
                $"/files/{file.Code}/download");

            Assert.Equal(
                HttpStatusCode.OK,
                allowed.StatusCode);
        }

        using var blocked = await _client.GetAsync(
            $"/files/{file.Code}/download");

        Assert.Equal(
            HttpStatusCode.NotFound,
            blocked.StatusCode);

        using var history = await SendAsync(
            HttpMethod.Get, "/files", Owner);

        var records = await history.Content
            .ReadFromJsonAsync<List<FileResponseDto>>();

        Assert.Empty(records!);
    }

    [Fact]
    public async Task ExpiredFile_IsNotAccessible()
    {
        var file = await UploadAsync(image: true);

        using (var scope = _factory.Services.CreateScope())
        {
            var database = scope.ServiceProvider
                .GetRequiredService<cwContext>();

            var entity = await database.SharedFile
                .SingleAsync(f => f.Code == file.Code);

            entity.ExpiresAt = DateTime.UtcNow.AddMinutes(-5);

            await database.SaveChangesAsync();
        }

        foreach (var suffix in new[] { "", "/preview", "/download" })
        {
            using var response = await _client.GetAsync(
                $"/files/{file.Code}{suffix}");

            Assert.Equal(
                HttpStatusCode.NotFound,
                response.StatusCode);
        }

        using var history = await SendAsync(
            HttpMethod.Get, "/files", Owner);

        var records = await history.Content
            .ReadFromJsonAsync<List<FileResponseDto>>();

        Assert.Empty(records!);
    }

    [Fact]
    public async Task LegacyJsonUpload_IsRejected()
    {
        using var response = await _client.PostAsJsonAsync(
            "/files",
            new
            {
                code = "invalid",
                storagePath = "uploads/invalid.txt"
            });

        Assert.Equal(
            HttpStatusCode.UnsupportedMediaType,
            response.StatusCode);
    }

    [Fact]
    public async Task ConcurrentDownloads_EnforceLimit()
    {
        var file = await UploadAsync(maxDownloads: 2);

        var gate = new TaskCompletionSource<bool>(
            TaskCreationOptions.RunContinuationsAsynchronously);

        var requests = Enumerable.Range(0, 8)
            .Select(_ => Task.Run(async () =>
            {
                await gate.Task;

                using var response = await _client.GetAsync(
                    $"/files/{file.Code}/download");

                return response.StatusCode;
            }))
            .ToArray();

        gate.SetResult(true);

        var statuses = await Task.WhenAll(requests);

        Assert.Equal(2, statuses.Count(
            s => s == HttpStatusCode.OK));

        Assert.Equal(6, statuses.Count(
            s => s == HttpStatusCode.NotFound));

        using var scope = _factory.Services.CreateScope();

        var database = scope.ServiceProvider
            .GetRequiredService<cwContext>();

        var entity = await database.SharedFile
            .SingleAsync(f => f.Code == file.Code);

        Assert.Equal(2, entity.DownloadCount);
    }

    [Fact]
    public async Task RateLimiter_BlocksExcessiveRequests()
    {
        var file = await UploadAsync(password: Password);

        for (var i = 0; i < 60; i++)
        {
            using var response = await _client.GetAsync(
                $"/files/{file.Code}/download");

            Assert.Equal(
                HttpStatusCode.Forbidden,
                response.StatusCode);
        }

        using var blocked = await _client.GetAsync(
            $"/files/{file.Code}/download");

        Assert.Equal(
            HttpStatusCode.TooManyRequests,
            blocked.StatusCode);

        var metadata = await _client
            .GetFromJsonAsync<FileResponseDto>(
                $"/files/{file.Code}");

        Assert.Equal(0, metadata!.DownloadCount);
    }

    [Fact]
    public async Task Cleanup_RemovesInactiveFilesAndPreservesActiveFiles()
    {
        var expired = await UploadAsync();
        var exhausted = await UploadAsync(maxDownloads: 1);
        var deleted = await UploadAsync();
        var active = await UploadAsync();

        var codes = new[]
        {
            expired.Code,
            exhausted.Code,
            deleted.Code,
            active.Code
        };

        var paths = new Dictionary<string, string>();

        using (var scope = _factory.Services.CreateScope())
        {
            var database = scope.ServiceProvider
                .GetRequiredService<cwContext>();

            var entities = await database.SharedFile
                .Where(f => codes.Contains(f.Code))
                .ToListAsync();

            Assert.Equal(4, entities.Count);

            foreach (var entity in entities)
            {
                paths[entity.Code] = Path.Combine(
                    _factory.TestRoot,
                    entity.StoragePath);

                Assert.True(File.Exists(paths[entity.Code]));

                if (entity.Code == expired.Code)
                    entity.ExpiresAt = DateTime.UtcNow.AddMinutes(-5);

                if (entity.Code == exhausted.Code)
                    entity.DownloadCount = 1;

                if (entity.Code == deleted.Code)
                    entity.IsDeleted = true;
            }

            await database.SaveChangesAsync();
        }

        var inactiveCodes = new[]
        {
            expired.Code,
            exhausted.Code,
            deleted.Code
        };

        using var cleanup = ActivatorUtilities
            .CreateInstance<cw.Services.ExpiredFileCleanupService>(
                _factory.Services);

        using var timeout = new CancellationTokenSource(
            TimeSpan.FromSeconds(15));

        await cleanup.StartAsync(timeout.Token);

        try
        {
            while (inactiveCodes.Any(
                code => File.Exists(paths[code])))
            {
                await Task.Delay(100, timeout.Token);
            }
        }
        finally
        {
            using var stopTimeout = new CancellationTokenSource(
                TimeSpan.FromSeconds(5));

            await cleanup.StopAsync(stopTimeout.Token);
        }

        foreach (var code in inactiveCodes)
        {
            Assert.False(File.Exists(paths[code]));
        }

        Assert.True(File.Exists(paths[active.Code]));

        using var verificationScope =
            _factory.Services.CreateScope();

        var verificationDb = verificationScope.ServiceProvider
            .GetRequiredService<cwContext>();

        var records = await verificationDb.SharedFile
            .Where(f => codes.Contains(f.Code))
            .ToListAsync();

        Assert.Equal(4, records.Count);

        Assert.All(
            records.Where(f => f.Code != active.Code),
            f => Assert.True(f.IsDeleted));

        Assert.False(
            records.Single(f => f.Code == active.Code)
                .IsDeleted);
    }

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }
}