namespace cw.Services;

public interface IFileStorageService
{
    string CreatePath(string fileName);
    Task SaveAsync(string storagePath, Stream input, CancellationToken cancellationToken);
    // Returns an owned, seekable stream positioned at zero, or null for a missing file.
    // The caller is responsible for disposing the stream.
    Task<Stream?> OpenReadAsync(string storagePath, CancellationToken cancellationToken);
    // Returns true if removed, false if already absent; throws on failure.
    Task<bool> DeleteAsync(string storagePath, CancellationToken cancellationToken);
}

public sealed class InvalidStoragePathException : Exception
{
    public InvalidStoragePathException(string message) : base(message) { }
}
