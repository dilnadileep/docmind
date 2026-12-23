# DocMind

[![CI](https://github.com/dilnadileep/docmind/actions/workflows/ci.yml/badge.svg)](https://github.com/dilnadileep/docmind/actions/workflows/ci.yml)
[![Infra Validation](https://github.com/dilnadileep/docmind/actions/workflows/infra.yml/badge.svg)](https://github.com/dilnadileep/docmind/actions/workflows/infra.yml)

AI document Q&A application using Retrieval-Augmented Generation (RAG) where users upload PDFs and ask questions with page-level citations.

- **Live demo:** [https://docmind-pro.duckdns.org](https://docmind-pro.duckdns.org) *(runs on a small personal server and may be offline occasionally — see the [Screenshots](#screenshots) below)*

## Table of Contents

- [Screenshots](#screenshots)
- [What It Does](#what-it-does)
- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Key Engineering Decisions](#key-engineering-decisions)
- [Testing and CI](#testing-and-ci)
- [Getting Started Locally](#getting-started-locally)
- [Deployment](#deployment)
- [Environment Variables](#environment-variables)
- [Security Notes](#security-notes)
- [Known Limitations and Future Improvements](#known-limitations-and-future-improvements)
- [Project Story and Challenges Solved](#project-story-and-challenges-solved)
- [Author](#author)

## Screenshots

![Login page](docs/screenshots/login-page.png)
*Login page — Angular reactive forms with validation and NgRx auth state*

![Dashboard (Light theme)](docs/screenshots/dashbaord_light.png)
*Dashboard (light theme) — document/conversation summary cards, recent documents, and recent chats*

![Dashboard (Dark theme)](docs/screenshots/dashbaord_dark.png)
*Dashboard (dark theme) — persisted theme preference with `prefers-color-scheme` default*

![Document RAG chat page](docs/screenshots/chat_converisation.png)
*Document chat — conversation history, plain-text AI responses, and clickable page-level source citations*

## What It Does

- **Account management:** Register (with optional invite-code gate), log in, rotate JWT refresh tokens, update display name, change password (revoking active refresh tokens), and delete account (cascading DB rows and stored PDFs).
- **PDF library:** Upload PDFs with extension, MIME type, `%PDF` header, size, and page-count checks; search, sort, paginate, inspect paged text previews, and delete documents.
- **Background ingestion:** Extracts text page by page, chunks with overlap, embeds locally with FastEmbed, and indexes vectors in PostgreSQL (`pgvector`).
- **Cited RAG chat:** Create per-document conversations, ask follow-up questions with recent conversation history, and jump from source citations directly to the cited page in the document preview.
- **Dashboard & UX:** Summary counts, recent activity, loading skeletons, global error/rate-limit toasts, keyboard-accessible dialogs, light/dark theme toggle, and 404 handling.

## How It Works

1. **Upload:** The user uploads a PDF (`POST /api/v1/documents`). The API validates type, `%PDF` magic bytes, and `MAX_UPLOAD_MB` while streaming in chunks, stores the file with a generated UUID filename, saves a `processing` row, and queues a synchronous background worker task.
2. **Extract & Chunk:** `pypdf` extracts text page by page, normalizes whitespace, skips empty pages, and splits text into overlapping character chunks preserving `page_number` and `chunk_index` (failing safely if no extractable text is found or `MAX_PAGES` is exceeded).
3. **Embed & Store:** `FastEmbed` (`BAAI/bge-small-en-v1.5`, 384 dimensions) embeds chunks in batches and saves them into PostgreSQL `chunks` with a `pgvector` HNSW cosine index in one idempotent transaction.
4. **Retrieve & Answer:** When a question is asked, the backend embeds the question, queries top-K (`RAG_TOP_K`) user-scoped chunks above `RAG_MIN_SCORE`, skips the LLM call if nothing passes the threshold, or sends the delimited context + recent history to the configured LLM (`gemini` or `none`) and returns the answer with deduplicated page citations.

## Architecture

### Production Infrastructure

```mermaid
flowchart LR
    User["Browser / Client"] -->|HTTPS :443 / HTTP :80| Caddy["Caddy (Auto TLS + Security Headers)"]
    Caddy -->|HTTP :8080| Nginx["Nginx (Angular SPA + /api Proxy)"]
    Nginx -->|Static Assets| SPA["Angular 19 App"]
    Nginx -->|/api/* :8000| Backend["FastAPI + Gunicorn (WEB_CONCURRENCY=1)"]
    Backend -->|pgvector HNSW| Postgres[("PostgreSQL 16 + pgvector")]
    Backend -->|Named Volumes| Storage["/data/documents & /data/models"]
    Backend -->|HTTPS| Gemini["Google Gemini API"]
```

### RAG Query Flow

```mermaid
sequenceDiagram
    participant U as User (Angular)
    participant API as FastAPI Backend
    participant Emb as FastEmbed (Local)
    participant DB as PostgreSQL + pgvector
    participant LLM as Gemini / Noop Client

    U->>API: POST /conversations/{id}/messages {question}
    API->>API: Check auth, rate limit, daily limit
    API->>Emb: Embed question (384-dim)
    API->>DB: Cosine similarity search (user-scoped, top K)
    alt No chunk >= RAG_MIN_SCORE
        API-->>U: Fixed "not found in document" reply (no LLM call)
    else Relevant chunks found
        API->>LLM: System prompt + delimited context + recent history
        LLM-->>API: Answer text
        API->>DB: Save user + assistant messages & sources
        API-->>U: Assistant message with page citations
    end
```

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Angular 19 (standalone components, strict TypeScript), NgRx (`@ngrx/store`, `@ngrx/effects`), RxJS, Nginx |
| **Backend** | FastAPI, Gunicorn + Uvicorn workers, SQLAlchemy 2, Alembic, Pydantic Settings, `PyJWT`, `bcrypt`, `httpx` |
| **Database** | PostgreSQL 16 with `pgvector` (HNSW cosine similarity index) |
| **AI & PDF** | `pypdf`, `FastEmbed` (`BAAI/bge-small-en-v1.5`), Google Gemini API (plus `LLM_PROVIDER=none` offline mode) |
| **DevOps & IaC** | Docker & Docker Compose (dev + prod), Caddy, GitHub Actions, Terraform, Ansible, `gitleaks` |

## Key Engineering Decisions

- **JWT access + rotating refresh tokens:** Short-lived access tokens (`15` min) paired with opaque refresh tokens stored as SHA-256 hashes in PostgreSQL and rotated on use.
- **User-scoped access with `404` instead of `403`:** Document, chunk, page, and conversation queries filter by `user_id` and return `404` for missing or foreign resources to avoid leaking resource existence.
- **Background processing + polling:** PDF extraction/embedding runs in FastAPI's worker threadpool (`def` background task) while the Angular UI polls every 3 seconds until processing completes.
- **Safe plain-text AI rendering:** Chat messages render with `white-space: pre-wrap` and never use `innerHTML` or `bypassSecurityTrust*`.
- **Prompt-injection defence & relevance threshold:** System instructions treat retrieved PDF text as untrusted data; if no chunk meets `RAG_MIN_SCORE`, the LLM is skipped and a fixed message is returned.
- **Rate limits & daily quota:** In-memory per-minute rate limits protect auth and chat endpoints, plus a database-backed `DAILY_QUESTION_LIMIT_PER_USER` (`30`/day by default) protects LLM quota.
- **Production startup guardrails:** When `ENVIRONMENT=production`, startup aborts if `JWT_SECRET_KEY` is default or `< 32` bytes, `CORS_ORIGINS` contains `*`/`localhost`/`127.0.0.1`, or `DATABASE_URL` uses the default `docmind` password.
- **Non-root containers & IaC:** Both production backend (`appuser`) and frontend (`nginx`) containers run as non-root users; AWS provisioning and deployment are codified in `infra/` with Terraform and Ansible.

## Testing and CI

Two GitHub Actions workflows validate the repository automatically on `push` and `pull_request` to `main`:

- **App CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)):**
  - **Backend:** Runs `alembic upgrade head` against a real `pgvector/pgvector:pg16` service container, runs `pytest -v` (including the real PostgreSQL `pgvector` HNSW integration test; `LLM_PROVIDER=none` and fake embeddings where unit tests inject them), and runs strict `mypy app`.
  - **Frontend:** Runs Karma/Jasmine unit tests in `ChromeHeadlessNoSandbox` and verifies `ng build --configuration production`.
  - **Docker:** Builds both `backend/Dockerfile.prod` and `frontend/Dockerfile.prod` to confirm production images compile cleanly.
- **Infrastructure CI ([.github/workflows/infra.yml](.github/workflows/infra.yml)):**
  - Runs `terraform fmt -check -recursive`, `terraform validate`, `tflint`, `yamllint`, `ansible-lint`, and full-history `gitleaks` secret scanning (no AWS credentials used; never runs `apply`).

## Getting Started Locally

### Prerequisites

- Docker & Docker Compose
- *(Optional, for running without Docker)* Python `>=3.11` and Node.js `>=20.11`

### Run with Docker Compose

1. Clone the repository and copy the environment file:

```bash
git clone https://github.com/dilnadileep/docmind.git
cd docmind
cp .env.example .env
```

2. Choose your LLM mode in `.env`:
   - **No API key required (default):** Keep `LLM_PROVIDER=none` to test PDF upload, chunking, and vector retrieval (returns the top retrieved passages directly).
   - **Live AI answers with Gemini:** Set `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-2.5-flash` (or your preferred Gemini model), and `LLM_API_KEY=<your-key>`.

3. Build and start all services, then apply database migrations:

```bash
docker compose up -d --build
docker compose exec backend alembic upgrade head
```

4. Open the local services:
   - Frontend: `http://localhost:4200`
   - Backend API: `http://localhost:8000`
   - Health check: `http://localhost:8000/health`
   - Swagger UI (dev): `http://localhost:8000/docs`

### Run Tests and Migrations

```bash
# Backend migrations & tests (inside Docker)
docker compose exec backend alembic upgrade head
docker compose exec backend pytest -v
docker compose exec backend mypy app

# Frontend unit tests & production build (from frontend/)
cd frontend
npm test
npx ng build --configuration production
```

## Deployment

Production uses [docker-compose.prod.yml](docker-compose.prod.yml) with Caddy (automatic HTTPS or `:80` HTTP mode), Nginx (serving the Angular SPA and proxying `/api/`), Gunicorn + FastAPI (`WEB_CONCURRENCY=1`), and PostgreSQL 16 (`pgvector`).

- **Manual AWS EC2 guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Automated Terraform + Ansible IaC (WSL2):** [infra/README.md](infra/README.md)

Quick production start (after creating `.env.production` from [.env.production.example](.env.production.example)):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

## Environment Variables

| Variable | Meaning |
| --- | --- |
| `DOMAIN` | Public hostname for Caddy auto-HTTPS, or `:80` for plain HTTP testing |
| `ACME_CA` | ACME directory URL for Caddy (defaults to Let's Encrypt production; supports staging) |
| `APP_NAME` | FastAPI application title |
| `ENVIRONMENT` | `development` or `production` (enables strict startup security validation) |
| `ENABLE_DOCS` | Expose `/docs` and `/openapi.json` in production when `true` (default `false`) |
| `CORS_ORIGINS` | Comma-separated allowed origins (must not be `*` or `localhost` in production) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | PostgreSQL credentials and database name |
| `DATABASE_URL` | Full SQLAlchemy PostgreSQL connection string |
| `JWT_SECRET_KEY` | Signing secret for JWT tokens (at least 32 bytes in production) |
| `JWT_ALGORITHM` | JWT signing algorithm (`HS256`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` / `REFRESH_TOKEN_EXPIRE_DAYS` | Access and refresh token lifetimes |
| `WEB_CONCURRENCY` | Gunicorn worker count (default `1` to keep RAM usage low) |
| `MAX_UPLOAD_MB` / `MAX_PAGES` | Maximum PDF file size (MB) and page count |
| `STORAGE_DIR` / `EMBEDDING_CACHE_DIR` | Paths for uploaded PDFs and FastEmbed model cache |
| `EMBEDDING_MODEL_NAME` / `EMBEDDING_DIMENSION` / `EMBEDDING_BATCH_SIZE` | FastEmbed model configuration |
| `LLM_PROVIDER` / `LLM_MODEL` / `LLM_API_KEY` | LLM provider (`none` or `gemini`), model name, and API key |
| `LLM_TIMEOUT_SECONDS` / `LLM_MAX_OUTPUT_TOKENS` | Request timeout and output token cap for LLM calls |
| `RAG_TOP_K` / `RAG_MIN_SCORE` | Top-K retrieved chunks and minimum cosine similarity threshold |
| `CHAT_RATE_LIMIT_PER_MINUTE` / `AUTH_RATE_LIMIT_PER_MINUTE` | In-memory per-minute rate limits for chat and auth |
| `DAILY_QUESTION_LIMIT_PER_USER` | Max questions per user per UTC day (`0` = unlimited) |
| `REGISTRATION_INVITE_CODE` | Optional invite code required during registration |
| `TRUST_PROXY_HEADERS` | Trust `X-Forwarded-For` from Caddy/Nginx (`true` in production compose) |

## Security Notes

- `postgres`, `backend`, and `frontend` bind no host ports in `docker-compose.prod.yml`; only Caddy exposes `80` and `443`.
- Caddy overwrites `X-Forwarded-For` with `{remote_host}`, Nginx forwards it unchanged (`$http_x_forwarded_for`), and neither logs `Authorization` headers or request bodies.
- SSH on EC2 is restricted to a single operator IP (`/32` or `/24+`), password auth and root login are disabled, EBS root volumes are encrypted, and IMDSv2 (`http_put_response_hop_limit = 1`) is enforced.
- Secrets are stored in `.env.production` (mode `0600`, gitignored) or encrypted `ansible-vault` (`vault.yml`, gitignored), never committed to git.

## Known Limitations and Future Improvements

- **In-memory rate limiting:** Auth and chat per-minute limiters are in-memory per process (`WEB_CONCURRENCY=1`), so scaling to multiple workers or servers would require Redis.
- **Local disk file storage:** Uploaded PDFs are stored on a Docker volume rather than S3/object storage.
- **No OCR for scanned PDFs:** Image-only PDFs fail safely with an explanatory message; OCR is not yet implemented.
- **No external task queue:** Ingestion uses FastAPI `BackgroundTasks` instead of Celery/RQ, so in-flight jobs do not survive container restarts.
- **Single-server deployment & local backups:** Daily `pg_dump` backups live on the EC2 disk (`make backup-download` copies them locally; off-site S3 backup is a planned improvement).
- **JWT storage in `localStorage`:** Access and refresh tokens are stored in `localStorage` rather than `HttpOnly` cookies.

## Project Story and Challenges Solved

DocMind was built to practice designing and shipping a complete full-stack AI application using AI-assisted development, where every vertical slice (auth, ingestion, RAG, UI, CI, and IaC) was reviewed, hardened, and verified with automated tests.

**Challenges and fixes along the way:**
- **Non-root FastEmbed cache permissions:** Running the production backend as non-root `appuser` caused HuggingFace/FastEmbed downloads to fail writing to `/nonexistent/.cache`; fixed by creating a writable `/home/appuser`, pinning `HF_HOME`/`XDG_CACHE_HOME` to `/data/models`, and setting `HF_HUB_DISABLE_XET=1`.
- **Production startup guardrails & URL-safe secrets:** Added strict startup checks for `JWT_SECRET_KEY`, `CORS_ORIGINS`, and `DATABASE_URL`, and added a hex-only secret generator (`infra/scripts/generate-secrets.sh`) after special characters in passwords broke PostgreSQL URL parsing.
- **Docker Compose container name collisions:** Separated dev and prod stacks with explicit project naming (`-p docmind_prod`) and distinct `*-prod` container names.
- **DNS before Caddy TLS issuance:** Moved the Ansible `duckdns` role to run *before* `app` starts Caddy, and split the post-deploy health check so Caddy's initial HTTP->HTTPS redirect and certificate issuance do not fail the playbook.
- **IP-restricted SSH & UFW vs Docker:** Restricted EC2 SSH to `my_ip_cidr` (rejecting `0.0.0.0/0` in Terraform) and relied on the AWS Security Group instead of `ufw`, since Docker's published ports bypass `ufw` rules via `iptables`.

## Author

**Dilna Dileep**
- GitHub: [https://github.com/dilnadileep](https://github.com/dilnadileep)
- LinkedIn: _Add your LinkedIn profile URL here_
