using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;
using cw.Models;

namespace cw.Controllers
{
    [Route("files")]              // brief yêu cầu /files, không phải /api/SharedFiles
    [ApiController]
    public class SharedFilesController : ControllerBase
    {
        private readonly cwContext _context;

        public SharedFilesController(cwContext context)
        {
            _context = context;
        }

        // GET: /files
        [HttpGet]
        public async Task<ActionResult<IEnumerable<SharedFile>>> GetAll()
        {
            return await _context.SharedFile
                .Where(f => !f.IsDeleted)
                .ToListAsync();
        }

        // GET: /files/{code}
        [HttpGet("{code}")]
        public async Task<ActionResult<SharedFile>> GetByCode(string code)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null) return NotFound();

            // file đã hết hạn thì coi như không tồn tại
            if (file.ExpiresAt.HasValue && file.ExpiresAt.Value < DateTime.UtcNow)
                return NotFound();

            // vượt quá số lượt tải cho phép
            if (file.MaxDownloads.HasValue && file.DownloadCount >= file.MaxDownloads.Value)
                return NotFound();

            return file;
        }

        // POST: /files
        [HttpPost]
        public async Task<ActionResult<SharedFile>> Create(SharedFile sharedfile)
        {
            if (await _context.SharedFile.AnyAsync(f => f.Code == sharedfile.Code))
                return Conflict(new { message = $"Code '{sharedfile.Code}' đã tồn tại." });

            sharedfile.CreatedAt = DateTime.UtcNow;
            sharedfile.DownloadCount = 0;
            sharedfile.IsDeleted = false;

            _context.SharedFile.Add(sharedfile);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is SqlException { Number: 2601 or 2627 })
            {
                // phòng trường hợp hai request cùng lúc lọt qua kiểm tra ở trên
                return Conflict(new { message = $"Code '{sharedfile.Code}' đã tồn tại." });
            }

            return CreatedAtAction(nameof(GetByCode), new { code = sharedfile.Code }, sharedfile);
        }

        // DELETE: /files/{code}
        [HttpDelete("{code}")]
        public async Task<IActionResult> Delete(string code)
        {
            var file = await _context.SharedFile
                .FirstOrDefaultAsync(f => f.Code == code && !f.IsDeleted);

            if (file == null) return NotFound();

            file.IsDeleted = true;        // xóa mềm, không xóa cứng
            await _context.SaveChangesAsync();

            return NoContent();
        }
    }
}