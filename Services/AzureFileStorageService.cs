using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;

namespace cw.Services;

public sealed class AzureFileStorageService : IFileStorageService
{
    private const string CloudPrefix = "azure/uploads/";

    private readonly BlobContainerClient _container;
    private readonly LocalFileStorageService _local;

    public AzureFileStorageService(
        IWebHostEnvironment env,
        IConfiguration configuration)
    {
        _local = new LocalFileStorageService(env);

        var connectionString =
            configuration["Storage:ConnectionString"];

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "Azure Storage connection string is required.");
        }

        var containerName =
            configuration["Storage:Container"] ?? "amd-files";

        _container = new BlobContainerClient(
            connectionString,
            containerName);

        if (_container.Uri.Scheme != "https" &&
            !(string.Equals(
            connectionString,
            "UseDevelopmentStorage=true",
            StringComparison.OrdinalIgnoreCase)
          || (env.EnvironmentName == "Development"
              && _container.Uri.Host == "devstoreaccount1.blob.amd.test"
              && _container.Uri.Port == 10000)))
        {
            throw new InvalidOperationException(
                "Azure Storage requires HTTPS outside Azurite.");
        }
    }

    public string CreatePath(string fileName)
    {
        return CloudPrefix + fileName;
    }

    private static bool IsCloudPath(string storagePath)
    {
        return storagePath.StartsWith(
            CloudPrefix,
            StringComparison.Ordinal);
    }

    private BlobClient GetBlob(string storagePath)
    {
        if (!IsCloudPath(storagePath))
        {
            throw new InvalidStoragePathException(
                "Invalid Azure storage path.");
        }

        var fileName = storagePath[CloudPrefix.Length..];

        if (string.IsNullOrWhiteSpace(fileName) ||
            fileName.Contains("..") ||
            fileName.EndsWith('.') ||
            fileName.Any(c =>
                !char.IsAsciiLetterOrDigit(c) &&
                c != '-' && c != '_' && c != '.'))
        {
            throw new InvalidStoragePathException(
                "Invalid Azure blob name.");
        }

        return _container.GetBlobClient(
            "uploads/" + fileName);
    }

    public async Task SaveAsync(
        string storagePath,
        Stream input,
        CancellationToken cancellationToken)
    {
        if (!IsCloudPath(storagePath))
        {
            await _local.SaveAsync(
                storagePath, input, cancellationToken);

            return;
        }

        var blob = GetBlob(storagePath);

        await _container.CreateIfNotExistsAsync(
            PublicAccessType.None,
            cancellationToken: cancellationToken);

        await blob.UploadAsync(
            input,
            overwrite: false,
            cancellationToken: cancellationToken);
    }

    public async Task<Stream?> OpenReadAsync(
        string storagePath,
        CancellationToken cancellationToken)
    {
        if (!IsCloudPath(storagePath))
        {
            return await _local.OpenReadAsync(
                storagePath, cancellationToken);
        }

        var blob = GetBlob(storagePath);

        try
        {
            if (!blob.CanGenerateSasUri)
            {
                throw new InvalidOperationException(
                    "Storage credentials cannot generate SAS URLs.");
            }

            var sasBuilder = new BlobSasBuilder
            {
                BlobContainerName = _container.Name,
                BlobName = blob.Name,
                Resource = "b",
                ExpiresOn = DateTimeOffset.UtcNow.AddMinutes(2),
                Protocol = blob.Uri.Scheme == "https"
                    ? SasProtocol.Https
                    : SasProtocol.HttpsAndHttp
            };

            sasBuilder.SetPermissions(
                BlobSasPermissions.Read);

            var signedUri = blob.GenerateSasUri(sasBuilder);

            var signedClient = new BlobClient(signedUri);

            var result = await signedClient.DownloadContentAsync(
                cancellationToken: cancellationToken);

            return result.Value.Content.ToStream();
        }
        catch (RequestFailedException ex)
            when (ex.Status == 404)
        {
            return null;
        }
    }

    public async Task<bool> DeleteAsync(
        string storagePath,
        CancellationToken cancellationToken)
    {
        if (!IsCloudPath(storagePath))
        {
            return await _local.DeleteAsync(
                storagePath, cancellationToken);
        }

        var blob = GetBlob(storagePath);

        var result = await blob.DeleteIfExistsAsync(
            DeleteSnapshotsOption.IncludeSnapshots,
            cancellationToken: cancellationToken);

        return result.Value;
    }
}