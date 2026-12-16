#!/bin/sh
set -eu

# Run database migrations safely on startup before serving traffic.
alembic upgrade head

# Default WEB_CONCURRENCY to 1: each worker loads its own FastEmbed model into RAM,
# and in-memory rate limiters are per-process (more workers increase memory usage
# and multiply per-process rate limits).
exec gunicorn app.main:app \
    --worker-class uvicorn.workers.UvicornWorker \
    --workers "${WEB_CONCURRENCY:-1}" \
    --bind "0.0.0.0:8000" \
    --timeout 120 \
    --access-logfile - \
    --error-logfile -
