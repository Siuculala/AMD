# File & Image Sharing Service

AMD201 - Advanced Microservices Deployment
Group 03 | Greenwich Vietnam, Hanoi

## Live Application

- Website: https://amd-frontend-production-33789afd.up.railway.app
- Backend API: https://amd-backend-production-8bfb11ed.up.railway.app
- Health Check: https://amd-backend-production-8bfb11ed.up.railway.app/health
- Repository: https://github.com/Siuculala/AMD

## Project Overview

A cloud-deployed file and image sharing application that allows users to
upload files, generate short shareable links, preview supported images,
download files and manage their upload history.

The application separates file metadata from binary storage and supports
multiple database and storage providers across development, testing
and production environments.

## Features

- Drag-and-drop upload and file picker
- Support for files up to 10 MiB
- Real-time upload progress
- Automatically generated short sharing links
- Automatic clipboard copying
- Browser-based image preview
- File download
- Configurable expiry time
- Configurable download limits
- Password-protected files
- Browser-specific upload history
- Owner-authorized file deletion
- Automatic cleanup of expired files
- Cloud object storage with temporary signed URLs
- Responsive single-page application

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router, Axios |
| Web Server | Nginx |
| Backend | ASP.NET Core 10 Web API |
| ORM | Entity Framework Core 10 |
| Development Database | SQL Server / LocalDB |
| Production Database | Supabase PostgreSQL |
| Development Storage | Local disk / Azurite |
| Production Storage | Supabase S3-compatible Storage |
| Backend Testing | xUnit |
| Frontend Testing | Vitest |
| Static Analysis | ESLint |
| Containerization | Docker and Docker Compose |
| Container Registry | Docker Hub |
| CI/CD | GitHub Actions |
| Cloud Hosting | Railway |

## System Architecture

```mermaid
flowchart TD
    U[User Browser] -->|HTTPS| F[React SPA / Nginx]
    F -->|REST API| B[ASP.NET Core Web API]
    B --> D[(Supabase PostgreSQL)]
    B --> S[Supabase S3 Object Storage]
    B --> C[Background Cleanup Service]
    C --> D
    C --> S
```

The frontend communicates with the backend through a same-origin
Nginx reverse proxy. PostgreSQL stores file metadata, ownership
information and access restrictions. Binary file content is stored
separately in a private cloud storage bucket.

## REST API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /health | Service health check |
| POST | /files | Upload a file |
| POST | /files/upload | Upload a file |
| GET | /files | Retrieve the current owner's upload history |
| GET | /files/{code} | Retrieve file metadata |
| GET | /files/{code}/preview | Preview a supported image |
| GET | /files/{code}/download | Download a file |
| DELETE | /files/{code} | Delete an owned file |

Uploads use multipart/form-data.

The API supports optional expiry times, maximum download counts
and file passwords.

Ownership-sensitive operations use the X-Owner-Token header.
Password-protected file access uses the X-File-Password header.

Invalid, expired, deleted or exhausted sharing links are handled
by the API without exposing internal storage paths or credentials.

## Database Design

The Files table stores:

- Unique short sharing code
- Original file name and MIME type
- File size and storage reference
- Image classification
- Creation and expiry timestamps
- Maximum and current download counts
- Owner token
- Password hash
- Soft-delete status

SQL Server and PostgreSQL use separate EF Core migrations.
Production PostgreSQL migrations run during application startup.

Demonstration seed records are excluded from the production
PostgreSQL database.

## Storage Architecture

The backend supports interchangeable storage implementations:

| Provider | Purpose |
|---|---|
| Local | Local development and basic storage |
| Azure | Azure Blob-compatible storage, tested with Azurite |
| S3 | Production Supabase object storage |

The production storage bucket is private.

Temporary signed URLs are generated and consumed by the backend,
rather than being exposed directly to users. This allows the API
to enforce password protection, expiry and download restrictions
before transferring file content.

## Security and Design Decisions

- Random short codes instead of sequential public identifiers
- Unique database constraints on sharing codes
- File size validation
- File signature checks for supported image formats
- Safe storage object names
- Hashed file passwords
- Owner-token validation for history and deletion
- Rate limiting for download and preview requests
- Atomic download-count updates
- Private cloud object storage
- HTTPS communication
- PostgreSQL TLS certificate verification
- Environment-based configuration
- No production credentials committed to the repository

The service uses capability-based sharing links rather than
registered user accounts. Upload history is associated with
a token stored in the user's browser.

Soft deletion prevents further access while allowing the
cleanup service to manage physical file removal.

## Local Development with Docker

### Prerequisites

- Git
- Docker Desktop
- Docker Compose

Clone the repository:

```bash
git clone https://github.com/Siuculala/AMD.git
cd AMD
```

Create a local .env file in the repository root:

```dotenv
MSSQL_SA_PASSWORD=YOUR_STRONG_LOCAL_PASSWORD
```

Replace the placeholder with a strong SQL Server password.
Do not commit the .env file.

Start all services:

```bash
docker compose up -d --build
```

Open:

http://localhost:8080

Inspect container status:

```bash
docker compose ps
```

View service logs:

```bash
docker compose logs -f
```

Stop the application:

```bash
docker compose down
```

SQL Server and Azurite data are persisted using Docker volumes.

## Automated Testing

The project contains 174 automated tests in the verified
test baseline.

| Test Category | Tests |
|---|---:|
| Backend Unit Tests | 18 |
| Backend API Integration Tests | 9 |
| Azurite Integration Tests | 3 |
| Frontend Automated Tests | 144 |
| Total | 174 |

The tests cover file handling, validation, sharing links,
access restrictions, API behavior, storage operations
and frontend interactions.

Run backend tests:

```bash
dotnet test cw.slnx -c Release
```

The Azurite integration tests additionally require a running
Azurite instance and RUN_AZURE_STORAGE_TESTS=1.

Run frontend checks:

```bash
cd FileSharing.Client
npm ci
npm run lint
npx vitest run
npm run build
```

Production PostgreSQL and Supabase S3 have also been tested
manually. These checks are separate from the automated test count.

## CI/CD Pipeline

```mermaid
flowchart TD
    A[Pull Request / Push to master] --> B[GitHub Actions]
    B --> C[Backend Build and Tests]
    B --> D[Frontend Lint, Tests and Build]
    C --> E[Docker Image Build]
    D --> E
    E --> F[Docker Hub - master only]
    F --> G[Railway Image Auto Updates]
    G --> H[Production Application]
```

The workflow is defined in:

.github/workflows/ci-cd.yml

Pull requests trigger automated validation and Docker builds.

Successful builds on master publish two Docker images:

- khoa546204/amd-backend:latest
- khoa546204/amd-frontend:latest

Images are additionally tagged with the corresponding Git commit SHA.

Railway is configured to monitor the latest tags and automatically
redeploy services when a new image digest is detected.

Registry update detection is periodic and is not guaranteed
to occur immediately after a GitHub push.

## Production Deployment

| Component | Platform |
|---|---|
| Frontend Container | Railway |
| Backend Container | Railway |
| Relational Database | Supabase PostgreSQL |
| Object Storage | Supabase S3 |
| Container Registry | Docker Hub |

Production credentials and connection settings are configured
through Railway environment variables.

Database passwords, storage credentials and registry tokens
must not be included in source control.

The production backend uses a health-check endpoint at /health.

## Background Cleanup

The ExpiredFileCleanupService periodically processes expired
files and files that have reached their download limits.

The cleanup interval is one minute in Development and
24 hours in Production.

Physical file cleanup depends on the application remaining
active. Logical access restrictions are enforced independently
by the API.

## Project Structure

```text
AMD/
├── Controllers/
├── DTO/
├── Data/
├── Models/
├── Migrations/
├── Services/
├── FileSharing.Client/
├── docs/
├── .github/workflows/
├── Dockerfile
├── docker-compose.yml
├── cw.csproj
├── cw.slnx
└── README.md
```

## Team and Contributions

| Member | Contribution |
|---|---|
| Nguyen Danh Hung | Database design, data models, EF Core, initial migrations and repository coordination |
| Phaothep Banthao | Initial RESTful API implementation |
| Le Gia Khoa | Frontend development, backend integration and enhancement, security features, automated testing, cloud storage, PostgreSQL integration, Docker, CI/CD and production deployment |
| Le Minh Nhat | Contribution and membership status pending confirmation |

## Deployment Limitations

- Maximum supported file size: 10 MiB.
- Upload history is associated with the current browser token.
- Railway hosting availability depends on the active plan and credits.
- Automatic image updates depend on registry polling.
- Production end-to-end validation and automatic redeployment
  verification should be completed before the final demonstration.

## Academic Project

Developed for the AMD201 Advanced Microservices Deployment
group assignment at Greenwich Vietnam.
