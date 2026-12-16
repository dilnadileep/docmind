# DocMind

Full-stack RAG application where users upload PDFs and ask questions with cited answers.

## Screenshots

![Login page (Angular, reactive forms, NgRx)](docs/screenshots/login-page.png)
*Login page (Angular, reactive forms, NgRx)*

![Document RAG chat page (Angular, NgRx, cited sources)](docs/screenshots/chat_converisation.png)
*Document RAG chat page (Angular, NgRx, cited sources)*

![Dashboard (Light theme)](docs/screenshots/dashbaord_light.png)
*Dashboard — Light theme (summary cards, recent documents & conversations)*

![Dashboard (Dark theme)](docs/screenshots/dashbaord_dark.png)
*Dashboard — Dark theme*

## Tech Stack

- **Frontend:** Angular (standalone components, RxJS, NgRx, strict TypeScript)
- **Backend:** FastAPI, SQLAlchemy, Alembic, JWT auth
- **Database:** PostgreSQL with `pgvector`
- **Infrastructure:** Docker Compose, GitHub Actions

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
- [x] 47 backend tests and 67 frontend tests passing; production `ng build` passing

## Features (Planned)

- [x] User authentication (JWT)
- [x] PDF upload and text extraction
- [x] Chunking and `pgvector` embeddings
- [x] Question answering with cited sources
- [ ] CI pipeline with GitHub Actions
