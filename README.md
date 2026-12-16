# DocMind

[![CI](https://github.com/dilnadileep/docmind/actions/workflows/ci.yml/badge.svg)](https://github.com/dilnadileep/docmind/actions/workflows/ci.yml)

Full-stack RAG application where users upload PDFs and ask questions with cited answers.

> **Live Demo:** _Coming soon — deploy using [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and paste your URL here._

## Screenshots

![Login page (Angular, reactive forms, NgRx)](docs/screenshots/login-page.png)
*Login page (Angular, reactive forms, NgRx)*

![Document RAG chat page (Angular, NgRx, cited sources)](docs/screenshots/chat_converisation.png)
*Document RAG chat page (Angular, NgRx, cited sources)*

![Dashboard (Light theme)](docs/screenshots/dashbaord_light.png)
*Dashboard — Light theme (summary cards, recent documents & conversations)*

![Dashboard (Dark theme)](docs/screenshots/dashbaord_dark.png)
*Dashboard — Dark theme*

## Architecture

```mermaid
flowchart LR
    User["Browser / Client"] -->|HTTP/HTTPS :80/:443| Caddy["Caddy (TLS + Proxy)"]
    Caddy -->|HTTP :8080| Nginx["Nginx (Angular SPA + /api proxy)"]
    Nginx -->|Static files| SPA["Angular 19 App"]
    Nginx -->|/api/* :8000| Backend["FastAPI + Gunicorn (WEB_CONCURRENCY=1)"]
    Backend -->|pgvector HNSW| Postgres[("PostgreSQL 16 + pgvector")]
    Backend -->|Local volume| Storage["PDF Storage & FastEmbed Cache"]
    Backend -->|HTTPS| Gemini["Google Gemini API"]
```

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Angular 19 (standalone components, RxJS, NgRx, strict TypeScript), Nginx |
| **Backend** | FastAPI, Gunicorn + Uvicorn workers, SQLAlchemy 2, Alembic, JWT (`PyJWT` + `bcrypt`) |
| **RAG & Embeddings** | `pypdf`, `FastEmbed` (`BAAI/bge-small-en-v1.5`, 384-dim), Google Gemini API |
| **Database** | PostgreSQL 16 with `pgvector` (HNSW cosine similarity index) |
| **Infrastructure & CI** | Docker Compose (dev & prod), Caddy (auto HTTPS), GitHub Actions |

## Folder Structure

```text
docmind_project/
├── backend/
│   ├── alembic/              # Database migrations
│   ├── app/
│   │   ├── api/v1/           # Versioned API routers
│   │   ├── core/             # App config and security utilities
│   │   ├── db/               # SQLAlchemy engine, session, base
│   │   ├── models/           # ORM models
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # Business logic (PDF, RAG, auth)
│   │   └── main.py           # FastAPI application entrypoint
│   ├── tests/                # Pytest suite
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/         # Guards, interceptors, core services
│   │   │   ├── features/     # Feature routes & standalone components
│   │   │   ├── shared/       # Reusable UI components (loading/error states)
│   │   │   ├── store/        # NgRx state, actions, reducers, effects
│   │   │   ├── app.component.*
│   │   │   ├── app.config.ts
│   │   │   └── app.routes.ts
│   │   ├── index.html
│   │   ├── main.ts
│   │   └── styles.css
│   ├── angular.json
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig*.json
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

## Prerequisites

- Docker & Docker Compose
- Node.js `>=20.11` and `npm` (for local frontend development)
- Python `>=3.11` (for local backend development)

## Getting Started

1. Copy environment variables:

```bash
cp .env.example .env
```

2. Build and start all services with Docker Compose:

```bash
docker compose up -d --build
```

*(Omit `--build` on subsequent starts with `docker compose up -d`, or omit `-d` to stream logs in the foreground.)*

3. Apply database migrations:

```bash
docker compose exec backend alembic upgrade head
```

Services will be available at:
- Frontend: `http://localhost:4200`
- Backend API: `http://localhost:8000`
- Backend Health Check: `http://localhost:8000/health`
- API Docs (Swagger): `http://localhost:8000/docs`
- PostgreSQL (`pgvector`): `localhost:5432`

Useful Docker commands:

```bash
docker compose ps                         # Check container status
docker compose logs -f                    # Stream logs
docker compose exec backend pytest -v     # Run backend tests
docker compose down                       # Stop and remove containers
```

## Local Development (Without Docker for App Servers)

### Database Only

```bash
docker compose up -d postgres
```

### Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
pytest
```

### Frontend

```bash
cd frontend
npm install
npm start
```

Run frontend tests:

```bash
cd frontend
npm test
```

## Features done so far

- [x] Backend JWT authentication (register, login, refresh with rotation, logout, `/users/me`)
- [x] Frontend login, register, and protected dashboard pages with auth guards and refresh interceptor
- [x] PDF upload, chunked size/type validation, Docker volume storage, list/search/sort/pagination, and delete
- [x] Document processing pipeline (`pypdf` text extraction, chunking, `FastEmbed` embeddings, `pgvector` HNSW cosine search, and paged text preview)
- [x] RAG chat API & frontend chat UI (conversations, history, Gemini & offline `none` providers, prompt-injection defense, page-level citations with jump-to-page, and rate limiting)
- [x] Dashboard summary, profile/account management (edit name, change password, delete account), global error toasts, 404 route, accessibility pass, and light/dark theme toggle
- [x] CI pipeline with GitHub Actions (backend migrations, pytest + pgvector integration test, mypy, frontend Karma tests & prod build, Docker prod builds)
- [x] Production deployment setup (`Dockerfile.prod`, `nginx.conf`, `Caddyfile`, `docker-compose.prod.yml`, AWS EC2 deployment guide)

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for a step-by-step beginner guide to deploying DocMind on AWS EC2 with Docker Compose and Caddy (automatic HTTPS or plain HTTP IP mode).

Quick production start (after copying `.env.production.example` to `.env.production` and filling secrets):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

## Environment Variables

| Variable | Meaning |
| --- | --- |
| `DOMAIN` | Public domain for Caddy auto-HTTPS, or `:80` for plain HTTP testing |
| `ENVIRONMENT` | `development` or `production` (enables strict startup validation) |
| `ENABLE_DOCS` | Set `true` to expose `/docs` and `/openapi.json` in production (default `false`) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | PostgreSQL credentials and database name |
| `DATABASE_URL` | Full SQLAlchemy PostgreSQL connection string |
| `JWT_SECRET_KEY` | Secret key for signing JWT access tokens (min 32 bytes in production) |
| `JWT_ALGORITHM` | JWT signing algorithm (default `HS256`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token lifetime in minutes (default `15`) |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Refresh token lifetime in days (default `7`) |
| `WEB_CONCURRENCY` | Gunicorn worker count (default `1` to keep RAM usage low) |
| `MAX_UPLOAD_MB` / `MAX_PAGES` | Maximum PDF upload size (MB) and page count |
| `STORAGE_DIR` / `EMBEDDING_CACHE_DIR` | Directories for uploaded PDFs and FastEmbed model cache |
| `EMBEDDING_MODEL_NAME` / `EMBEDDING_DIMENSION` / `EMBEDDING_BATCH_SIZE` | FastEmbed model configuration |
| `LLM_PROVIDER` / `LLM_MODEL` / `LLM_API_KEY` | LLM backend (`none` or `gemini`), model name, and API key |
| `LLM_TIMEOUT_SECONDS` / `LLM_MAX_OUTPUT_TOKENS` | LLM request timeout and max output tokens |
| `RAG_TOP_K` / `RAG_MIN_SCORE` | Number of retrieved chunks and minimum cosine similarity threshold |
| `CHAT_RATE_LIMIT_PER_MINUTE` / `AUTH_RATE_LIMIT_PER_MINUTE` | Per-minute in-memory rate limits |
| `DAILY_QUESTION_LIMIT_PER_USER` | Max questions per user per UTC day (`0` = unlimited) |
| `REGISTRATION_INVITE_CODE` | Optional invite code required on registration when non-empty |
| `TRUST_PROXY_HEADERS` | Trust `X-Forwarded-For` from reverse proxy (`true` behind Caddy/Nginx) |
