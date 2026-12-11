using cw.Controllers;
using cw.DTOs;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace cw.Tests;

public class UploadValidationTests : IDisposable
{
    private readonly cwContext _context;
    private readonly SharedFilesController _controller;

    public UploadValidationTests()
    {
        var options = new DbContextOptionsBuilder<cwContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;

        _context = new cwContext(options);

        _controller = new SharedFilesController(
            _context,
            new TestEnvironment(),
            NullLogger<SharedFilesController>.Instance)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };
    }

    private static IFormFile CreateFile(int size = 100)
    {
        return new FormFile(
            new MemoryStream(new byte[size]),
            0,
            size,
            "file",
            "sample.bin")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/octet-stream"
        };
    }

    private static void AssertBadRequest(
        ActionResult<FileResponseDto> result)
    {
        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task Upload_RejectsMissingFile()
    {
        var result = await _controller.Upload(
            null!, null, null, "test-owner");

        AssertBadRequest(result);
    }

    [Fact]
    public async Task Upload_RejectsEmptyFile()
    {
        var result = await _controller.Upload(
            CreateFile(0), null, null, "test-owner");

        AssertBadRequest(result);
    }

    [Fact]
    public async Task Upload_RejectsFilesOver10MiB()
    {
        var result = await _controller.Upload(
            CreateFile(10 * 1024 * 1024 + 1),
            null, null, "test-owner");

        AssertBadRequest(result);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Upload_RejectsInvalidDownloadLimit(int limit)
    {
        var result = await _controller.Upload(
            CreateFile(), null, limit, "test-owner");

        AssertBadRequest(result);
    }

    [Fact]
    public async Task Upload_RejectsPastExpiration()
    {
        var result = await _controller.Upload(
            CreateFile(),
            DateTime.UtcNow.AddMinutes(-10),
            null,
            "test-owner");

        AssertBadRequest(result);
    }

    [Fact]
    public async Task Upload_RejectsOversizedOwnerToken()
    {
        var result = await _controller.Upload(
            CreateFile(),
            null,
            null,
            new string('a', 101));

        AssertBadRequest(result);
    }

    [Theory]
    [InlineData(7)]
    [InlineData(129)]
    public async Task Upload_RejectsInvalidPasswordLength(int length)
    {
        var result = await _controller.Upload(
            CreateFile(),
            null,
            null,
            "test-owner",
            new string('a', length));

        AssertBadRequest(result);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task History_RejectsMissingOwnerToken(string? token)
    {
        var result = await _controller.GetHistory(token);

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task History_RejectsOversizedOwnerToken()
    {
        var result = await _controller.GetHistory(
            new string('a', 101));

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    public void Dispose()
    {
        _context.Dispose();
    }

    private sealed class TestEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "cw";
        public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public string WebRootPath { get; set; } = Path.GetTempPath();

        public IFileProvider ContentRootFileProvider { get; set; }
            = new NullFileProvider();

        public IFileProvider WebRootFileProvider { get; set; }
            = new NullFileProvider();
    }
}