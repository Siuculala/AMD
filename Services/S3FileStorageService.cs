using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using System.Net;

namespace cw.Services;

public sealed class S3FileStorageService
    : IFileStorageService, IDisposable
{
    private const string Prefix = "s3/uploads/";

    private readonly AmazonS3Client _client;
    private readonly string _bucket;

    private static readonly HttpClient SignedHttp = new(
        new HttpClientHandler
        {
            AllowAutoRedirect = false
        })
    {
        Timeout = TimeSpan.FromSeconds(60),
        MaxResponseContentBufferSize = 10 * 1024 * 1024
    };

    public S3FileStorageService(IConfiguration configuration)
    {
        string Required(string name)
        {
            var value = configuration[name];

            if (string.IsNullOrWhiteSpace(value))
                throw new InvalidOperationException(
                    $"Missing configuration: {name}");

            return value;
        }

        var endpoint = Required("Storage:Endpoint");
        var region = Required("Storage:Region");
        var accessKey = Required("Storage:AccessKeyId");
        var secretKey = Required("Storage:SecretAccessKey");

        _bucket = configuration["Storage:Bucket"]
            ?? "amd-files";

        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps)
        {
            throw new InvalidOperationException(
                "S3 storage requires an HTTPS endpoint.");
        }

        var config = new AmazonS3Config
        {
            ServiceURL = endpoint.TrimEnd('/'),
            AuthenticationRegion = region,
            ForcePathStyle = true,
            RequestChecksumCalculation =
                RequestChecksumCalculation.WHEN_REQUIRED,
            ResponseChecksumValidation =
                ResponseChecksumValidation.WHEN_REQUIRED
        };

        _client = new AmazonS3Client(
            new BasicAWSCredentials(accessKey, secretKey),
            config);
    }

    public string CreatePath(string fileName)
        => Prefix + fileName;

    private static string GetKey(string storagePath)
    {
        if (!storagePath.StartsWith(
            Prefix, StringComparison.Ordinal))
        {
            throw new InvalidStoragePathException(
                "Invalid S3 storage path.");
        }

        var name = storagePath[Prefix.Length..];

        if (string.IsNullOrWhiteSpace(name)
            || name.Contains("..")
            || name.EndsWith('.')
            || name.Any(c =>
                !char.IsAsciiLetterOrDigit(c)
                && c != '-'
                && c != '_'
                && c != '.'))
        {
            throw new InvalidStoragePathException(
                "Invalid S3 object name.");
        }

        return "uploads/" + name;
    }

    public async Task SaveAsync(
        string storagePath,
        Stream input,
        CancellationToken cancellationToken)
    {
        var request = new PutObjectRequest
        {
            BucketName = _bucket,
            Key = GetKey(storagePath),
            InputStream = input,
            ContentType = "application/octet-stream",
            AutoCloseStream = false,
            UseChunkEncoding = false
        };

        await _client.PutObjectAsync(
            request, cancellationToken);
    }

    public async Task<Stream?> OpenReadAsync(
        string storagePath,
        CancellationToken cancellationToken)
    {
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _bucket,
            Key = GetKey(storagePath),
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.AddMinutes(2)
        };

        var signedUrl = _client.GetPreSignedURL(request);

        using var response = await SignedHttp.GetAsync(
            signedUrl, cancellationToken);

        if (response.StatusCode == HttpStatusCode.NotFound)
            return null;

        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"S3 signed read failed: {(int)response.StatusCode}");
        }

        var bytes = await response.Content
            .ReadAsByteArrayAsync(cancellationToken);

        return new MemoryStream(bytes, writable: false);
    }

    public async Task<bool> DeleteAsync(
        string storagePath,
        CancellationToken cancellationToken)
    {
        var key = GetKey(storagePath);

        try
        {
            await _client.GetObjectMetadataAsync(
                new GetObjectMetadataRequest
                {
                    BucketName = _bucket,
                    Key = key
                },
                cancellationToken);
        }
        catch (AmazonS3Exception ex)
            when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }

        await _client.DeleteObjectAsync(
            new DeleteObjectRequest
            {
                BucketName = _bucket,
                Key = key
            },
            cancellationToken);

        return true;
    }

    public void Dispose()
    {
        _client.Dispose();
    }
}
