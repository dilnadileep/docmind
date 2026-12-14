# DocMind Project Rules

## Project Overview
DocMind is a full-stack RAG application where users upload PDFs and ask questions with cited answers.

## Tech Stack
- **Frontend:** Angular (latest, standalone components, RxJS, NgRx, TypeScript strict)
- **Backend:** FastAPI, SQLAlchemy, Alembic, JWT auth
- **Database:** PostgreSQL with `pgvector`
- **Infrastructure & CI:** Docker Compose, GitHub Actions

## Rules
- Make small, focused changes.
- Write strictly typed code with no `any` (TypeScript strict mode on the frontend and full type annotations on the backend).
- Follow the planned folder structure (`frontend/src/app/{core,features,shared,store}` and `backend/app/{api/v1,core,db,models,schemas,services}`).
- Implement proper error handling and loading states on every screen.
- Write tests for all new code.
- Do not change the architecture unless explicitly asked.
- Always explain what was changed and why.
