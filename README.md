# EzCV — Resume Builder

Full-stack ATS CV & Cover Letter builder by **Kassa**, featuring a 100% client-side PDF engine (`@formepdf/core` WASM + `pdfjs-dist` live canvas preview), ATS scorer, X-Ray mode (`Alt+X`), and a Clean DDD Golang + PostgreSQL REST API.

## Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI (frontend & backend)
├── backend/                   # Golang REST API (DDD + Clean Architecture + Unit of Work)
├── frontend/                  # Next.js 16 App Router + @formepdf WASM
├── compose.yml                # Production / full-stack Docker Compose
├── compose.dev.yml            # Development Docker Compose
└── .env.example               # Environment variable template
```

## Quick Start (Docker Compose)

```bash
git clone https://github.com/nguyendinhhieu47/resume-builder.git
cd resume-builder
cp .env.example .env
docker compose up --build -d
```

- Web App (EzCV): http://localhost:3000
- Backend API Health: http://localhost:8080/api/v1/health
- PostgreSQL: `localhost:5432`
