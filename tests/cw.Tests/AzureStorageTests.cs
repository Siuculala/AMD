using Azure;
using Azure.Storage.Blobs;
using cw.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using System.Text;

namespace cw.Tests;

public sealed class AzureBlobFactAttribute : FactAttribute
{
    public AzureBlobFactAttribute()
    {
        if (Environment.GetEnvironmentVariable(
            "RUN_AZURE_STORAGE_TESTS") != "1")
        {
            Skip = "Azurite integration tests are disabled.";
        }
    }
}

public sealed class AzureStorageTests : IDisposable
{
    private const string ConnectionString =
        "UseDevelopmentStorage=true";

    private readonly string _root = Path.Combine(
        Path.GetTempPath(),
        "AMD-AzureTests",
        Guid.NewGuid().ToString("N"));

    private readonly BlobContainerClient _container;
    private readonly AzureFileStorageService _storage;

    private static readonly byte[] Payload =
        Encoding.UTF8.GetBytes("AMD Cloud Storage Integration Test");

    public AzureStorageTests()
    {
        Directory.CreateDirectory(_root);

        var containerName =
            "amd-tests-" + Guid.NewGuid().ToString("N");

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["Storage:ConnectionString"] =
                        ConnectionString,
                    ["Storage:Container"] =
                        containerName
                })
            .Build();

        var environment = new TestWebEnvironment
        {
            ContentRootPath = _root,
            WebRootPath = _root
        };

        _container = new BlobContainerClient(
            ConnectionString,
            containerName);

        _storage = new AzureFileStorageService(
            environment,
            configuration);
    }

    [AzureBlobFact]
    public async Task CloudFile_CompleteLifecycle()
    {
        var path = _storage.CreatePath("sample.txt");

        Assert.StartsWith("azure/uploads/", path);

        try
        {
            using var input = new MemoryStream(Payload);

            await _storage.SaveAsync(
                path, input, CancellationToken.None);

            var blob = _container.GetBlobClient(
                "uploads/sample.txt");

            Assert.True((await blob.ExistsAsync()).Value);

            await using (var output =
                await _storage.OpenReadAsync(
                    path, CancellationToken.None))
            {
                Assert.NotNull(output);

                using var buffer = new MemoryStream();

                await output!.CopyToAsync(buffer);

                Assert.Equal(Payload, buffer.ToArray());
            }

            Assert.True(await _storage.DeleteAsync(
                path, CancellationToken.None));

            Assert.False((await blob.ExistsAsync()).Value);

            Assert.Null(await _storage.OpenReadAsync(
                path, CancellationToken.None));
        }
        finally
        {
            await _container.DeleteIfExistsAsync();
        }
    }

    [AzureBlobFact]
    public async Task PrivateBlob_RejectsAnonymousAccess()
    {
        var path = _storage.CreatePath("private.txt");

        try
        {
            using var input = new MemoryStream(Payload);

            await _storage.SaveAsync(
                path, input, CancellationToken.None);

            var blob = _container.GetBlobClient(
                "uploads/private.txt");

            var anonymous = new BlobClient(blob.Uri);

            var error =
                await Assert.ThrowsAsync<RequestFailedException>(
                    async () =>
                    {
                        await anonymous.DownloadContentAsync();
                    });

            Assert.Contains(
                error.Status,
                new[] { 401, 403, 404 });

            await using var authorized =
                await _storage.OpenReadAsync(
                    path, CancellationToken.None);

            Assert.NotNull(authorized);

            using var buffer = new MemoryStream();

            await authorized!.CopyToAsync(buffer);

            Assert.Equal(Payload, buffer.ToArray());
        }
        finally
        {
            await _container.DeleteIfExistsAsync();
        }
    }

    [AzureBlobFact]
    public async Task AzureProvider_PreservesLegacyLocalFiles()
    {
        const string path = "uploads/legacy.txt";

        using var input = new MemoryStream(Payload);

        await _storage.SaveAsync(
            path, input, CancellationToken.None);

        var physicalPath = Path.Combine(
            _root, "uploads", "legacy.txt");

        Assert.True(File.Exists(physicalPath));

        await using (var output =
            await _storage.OpenReadAsync(
                path, CancellationToken.None))
        {
            Assert.NotNull(output);

            using var buffer = new MemoryStream();

            await output!.CopyToAsync(buffer);

            Assert.Equal(Payload, buffer.ToArray());
        }

        await _storage.DeleteAsync(
            path, CancellationToken.None);

        Assert.False(File.Exists(physicalPath));
    }

    public void Dispose()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, true);
        }
    }

    private sealed class TestWebEnvironment
        : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "cw";

        public string EnvironmentName { get; set; } = "Testing";

        public string ContentRootPath { get; set; } = "";

        public string WebRootPath { get; set; } = "";

        public IFileProvider ContentRootFileProvider
            { get; set; } = new NullFileProvider();

        public IFileProvider WebRootFileProvider
            { get; set; } = new NullFileProvider();
    }
}