# File Sharing Service - REST API

## Technology

- ASP.NET Core 10
- Entity Framework Core
- SQL Server
- React
- Local file storage

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /files | Upload a file |
| POST | /files/upload | Compatible upload endpoint |
| GET | /files | Owner upload history |
| GET | /files/{code} | File metadata |
| GET | /files/{code}/preview | Image preview |
| GET | /files/{code}/download | Download file |
| DELETE | /files/{code} | Delete owned file |

## Upload Parameters

Content-Type: multipart/form-data

| Parameter | Required | Description |
|---|---|---|
| file | Yes | Maximum 10 MiB |
| expiresAt | No | Future UTC expiration date |
| maxDownloads | No | Positive download limit |
| password | No | 8-128 characters |

## Request Headers

- X-Owner-Token: Required for upload history and owner deletion.
  Clients should also provide it when uploading.
- X-File-Password: Base64-encoded UTF-8 password for protected
  preview and download requests.

## Password Protection

Passwords are hashed using ASP.NET Core PasswordHasher (PBKDF2).
The original password and password hash are not returned by the API.
Metadata includes an isPasswordProtected flag.
Incorrect passwords do not consume download allowances.
File metadata remains public.
HTTPS is required for secure production access.

## Security and Validation

- Maximum file size: 10 MiB (10485760 bytes).
- Image signature validation: JPEG, PNG, GIF and WebP.
- Other file formats remain downloadable.
- Downloads are served as attachments.
- Owner tokens are compared case-sensitively.
- Atomic database updates enforce download limits.
- Storage paths are restricted to the uploads directory.
- Preview and download responses disable caching.
- Rate limiting: 60 preview/download requests per minute per IP.

## HTTP Status Codes

| Status | Meaning |
|---|---|
| 200 | Successful retrieval |
| 201 | Successful upload |
| 204 | Successful deletion |
| 400 | Invalid input |
| 403 | Invalid password or owner token |
| 404 | Missing, expired or exhausted file |
| 415 | Unsupported preview or request format |
| 429 | Too many requests |

## Automatic Cleanup

Expired, exhausted and logically deleted files are processed
by a background cleanup service.

Development interval: 1 minute.
Production interval: 24 hours.

Physical deletion failures are retried during subsequent cycles.

## Remaining Integration Tasks

- Automated backend unit and integration tests.
- Cloud storage and temporary signed download URLs.
- Production reverse proxy and rate limiter configuration.
- CI/CD and cloud deployment.

Cloud storage integration must preserve password verification,
expiration checks and atomic download limits before issuing URLs.

Image signature validation is not a complete malware scan.