# File & Image Sharing Service

AMD201 Group Assignment — Greenwich Vietnam, Hanoi.

A file sharing service where users upload a file, receive a short shareable
link, and optionally set an expiry time or a download limit. Images can be
previewed in the browser; other file types are downloaded. Expired files are
removed automatically by a scheduled background service.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | ASP.NET Core 10 Web API |
| Database | SQL Server (LocalDB for development) |
| ORM | Entity Framework Core 10 |
| Container | Docker (multi-stage build) |

## Architecture

```
Client (SPA)  →  ASP.NET Core Web API  →  EF Core  →  SQL Server
                          ↓
                  Local disk storage (wwwroot/uploads)
                          ↑
            ExpiredFileCleanupService (BackgroundService)
```

The API exposes REST endpoints under `/files`. Entity Framework Core maps the
`SharedFile` entity to the `Files` table. File metadata is stored in the
database; the file bytes themselves are stored on disk and referenced by
`StoragePath`.

A hosted background service runs on a timer, finds records that are past their
expiry date or have reached their download limit, deletes the physical file,
and marks the record as deleted.

## Prerequisites

- .NET 10 SDK
- Visual Studio 2026 with workloads:
  - ASP.NET and web development
  - Data storage and processing (provides SQL Server LocalDB)

## Getting started

```bash
git clone https://github.com/Siuculala/AMD.git
```

1. Open `cw.slnx` in Visual Studio
2. Open **Tools → NuGet Package Manager → Package Manager Console**
3. Run: `Update-Database`
4. Press **F5**
5. Open `https://localhost:7162/files` — it should return three records

The port may differ on your machine. Check the `Now listening on:` line in the
console window.

## API endpoints

| Method | Route | Description | Status codes |
|---|---|---|---|
| GET | `/files` | List all non-deleted files | 200 |
| GET | `/files/{code}` | Get one file by its short code | 200, 404 |
| POST | `/files` | Create a file record | 201, 409 |
| DELETE | `/files/{code}` | Soft-delete a file | 204, 404 |

Expired files and files that have reached their download limit return **404**,
the same as a file that does not exist. This is intentional — it prevents
callers from discovering which codes were previously valid.

`POST` returns **409 Conflict** when the `Code` already exists.

## Database schema

Table `Files`:

| Column | Type | Notes |
|---|---|---|
| Id | int | Primary key, identity |
| Code | nvarchar(12) | **Unique index** — the public identifier used in URLs |
| OriginalFileName | nvarchar(255) | Name as uploaded by the user |
| MimeType | nvarchar(100) | Determines preview vs download |
| SizeBytes | bigint | |
| StoragePath | nvarchar(500) | Path to the stored file |
| IsImage | bit | |
| CreatedAt | datetime2 | Set by the server, not the client |
| ExpiresAt | datetime2 | NULL = never expires. **Indexed** |
| MaxDownloads | int | NULL = unlimited |
| DownloadCount | int | Default 0 |
| OwnerToken | nvarchar(100) | Browser token for the upload history page |
| PasswordHash | nvarchar(255) | Reserved for password-protected files |
| ThumbnailPath | nvarchar(500) | Reserved for generated thumbnails |
| Width, Height | int | Reserved for image metadata |
| IsDeleted | bit | Soft delete |

### Design decisions

- **`Code` is the public identifier, not `Id`.** Sequential integer IDs in URLs
  would let anyone enumerate every file and reveal how many records exist.
- **Unique index on `Code`.** Every lookup filters on this column, and the
  constraint guarantees no two files can share a code.
- **Index on `ExpiresAt`.** The cleanup service filters on this column on every
  run; without the index it would scan the whole table.
- **Soft delete instead of `DELETE`.** Records can be recovered, and deleting a
  row that another part of the system still references is avoided.

## Seed data

Three records are seeded by the `SeedDemoData` migration, chosen to cover each
branch of the retrieval logic:

| Code | State | `GET /files/{code}` |
|---|---|---|
| `demo01` | Valid, no expiry | 200 |
| `demo02` | Expired | 404 |
| `demo03` | Download limit reached (5/5) | 404 |

The physical files do not exist on disk — only the metadata is seeded.

## Background service

`Services/ExpiredFileCleanupService.cs` runs on a timer: every minute in
Development, every 24 hours otherwise. On each run it deletes the physical file
and sets `IsDeleted` for every record that has expired or hit its download
limit.

Because `BackgroundService` is registered as a singleton and `DbContext` is
scoped, the service resolves the context through `IServiceScopeFactory` on each
run rather than injecting it directly.

## Testing the API

`cw.http` contains seven requests covering every status code. Open it in Visual
Studio and click **Send request** above each block.

| Request | Expected |
|---|---|
| `GET /files` | 200, three records |
| `GET /files/demo01` | 200 |
| `GET /files/demo02` | 404 (expired) |
| `GET /files/demo03` | 404 (download limit) |
| `POST /files` with a new code | 201 |
| `POST /files` with `demo01` | 409 |
| `DELETE /files/test99` | 204 |

## Team

| Member | Responsibility |
|---|---|
| Nguyễn Danh Hùng | Models, DbContext, migrations, seed data, cleanup service |
| Lê Minh Nhật | |
| Phaothep Banthao | |
| Lê Gia Khoa | |

## Working conventions

- Do not edit `Models/`, `Data/` or `Migrations/` directly — contact the owner
  of the data layer first, since changes there affect everyone.
- Run `git pull` and `Update-Database` after any migration is pushed.
- Migration names must not contain hyphens.