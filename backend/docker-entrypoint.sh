#!/usr/bin/env bash
# =============================================================================
# NESTSECURE - Backend entrypoint
# Espera a PostgreSQL y aplica migraciones antes de arrancar la API.
# Los workers de Celery no ejecutan migraciones (solo el proceso uvicorn),
# salvo que se fuerce con RUN_MIGRATIONS=true.
# =============================================================================
set -euo pipefail

DB_HOST="${POSTGRES_HOST:-postgres}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_WAIT_SECONDS="${DB_WAIT_SECONDS:-60}"

wait_for_db() {
  echo "Esperando a PostgreSQL en ${DB_HOST}:${DB_PORT}..."
  for _ in $(seq 1 "${DB_WAIT_SECONDS}"); do
    if pg_isready -h "${DB_HOST}" -p "${DB_PORT}" >/dev/null 2>&1; then
      echo "PostgreSQL disponible"
      return 0
    fi
    sleep 1
  done
  echo "PostgreSQL no respondió en ${DB_WAIT_SECONDS}s" >&2
  exit 1
}

should_migrate="${RUN_MIGRATIONS:-auto}"
if [ "${should_migrate}" = "auto" ]; then
  case "${1:-}" in
    uvicorn|gunicorn) should_migrate="true" ;;
    *) should_migrate="false" ;;
  esac
fi

if [ "${should_migrate}" = "true" ]; then
  wait_for_db
  echo "Aplicando migraciones (alembic upgrade head)..."
  alembic upgrade head
fi

exec "$@"
