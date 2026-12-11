using Microsoft.EntityFrameworkCore;

public sealed class PostgresCwContext : cwContext
{
    public PostgresCwContext(
        DbContextOptions<PostgresCwContext> options)
        : base(options)
    {
    }
}