using cw.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("cwContext")
    ?? throw new InvalidOperationException("Connection string 'cwContext' not found.");

builder.Services.AddDbContext<cwContext>(options => options.UseSqlServer(connectionString));

// 1. ตั้งกฎ CORS อนุญาตให้เว็บ React (localhost:5173) ยิงเข้ามาได้
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddHostedService<ExpiredFileCleanupService>();

var app = builder.Build();

// 2. เปิดหน้า Swagger UI (ใช้เฉพาะตอน Dev)
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "File Sharing API v1");
    });
}

app.UseHttpsRedirection();

// 3. เปิดสวิตช์ใช้งาน CORS (ต้องวางก่อน UseAuthorization และ MapControllers)
app.UseCors("AllowFrontend");

app.UseAuthorization();

app.MapControllers();

app.Run();