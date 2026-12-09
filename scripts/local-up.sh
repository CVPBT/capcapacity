#!/usr/bin/env bash
# Setup completo de desenvolvimento local:
#   PostgreSQL em Docker -> dependências -> Prisma -> migrações -> seed
#   -> build de produção -> servidor standalone.
#
# Uso:
#   pnpm local:up               # faz tudo e arranca em http://localhost:3000
#   SKIP_BUILD=1 pnpm local:up  # reutiliza o build existente
#   PORT=3100 pnpm local:up     # outra porta (alinha BETTER_AUTH_URL no .env)
#
# Requer Docker + Docker Compose e pnpm (ver docs/00-primeiros-passos.md).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker não encontrado. Instala Docker + Docker Compose." >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm não encontrado. Corre 'corepack enable' e tenta de novo." >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Criado .env a partir de .env.example (perfil A: PostgreSQL local)."
fi

if [[ ! -d node_modules ]]; then
  echo "A instalar dependências (pnpm install)..."
  pnpm install
fi

echo "A arrancar o PostgreSQL e o MailDev (Docker Compose)..."
docker compose --profile mail up -d db maildev

db_id="$(docker compose ps -q db)"
if [[ -z "$db_id" ]]; then
  echo "Não foi possível obter o contentor da BD." >&2
  exit 1
fi

status="unknown"
for _ in $(seq 1 60); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$db_id" 2>/dev/null || echo unknown)"
  [[ "$status" == "healthy" ]] && break
  sleep 1
done

if [[ "$status" != "healthy" ]]; then
  echo "A BD local não ficou healthy (estado: $status). Logs:" >&2
  docker compose logs --tail 30 db >&2 || true
  exit 1
fi

echo "BD local pronta em localhost:5433."

# MailDev (SMTP em 1025, UI em http://localhost:1080). O servidor local usa
# este SMTP por omissão para os emails de verificação/reset não se perderem.
maildev_ready=0
for _ in $(seq 1 30); do
  if (exec 3<>/dev/tcp/127.0.0.1/1025) 2>/dev/null; then
    exec 3>&-
    maildev_ready=1
    break
  fi
  sleep 1
done

if [[ "$maildev_ready" != "1" ]]; then
  echo "O MailDev não respondeu em localhost:1025. Logs:" >&2
  docker compose logs --tail 30 maildev >&2 || true
  exit 1
fi

export EMAIL_PROVIDER=smtp
export EMAIL_SMTP_HOST=127.0.0.1
export EMAIL_SMTP_PORT=1025
export EMAIL_SMTP_SECURE=false
export EMAIL_FROM="${EMAIL_FROM:-CapCapacity <no-reply@capcapacity.local>}"

echo "MailDev pronta: emails em http://localhost:1080"

pnpm db:generate
pnpm db:deploy
pnpm db:seed

if [[ "${SKIP_BUILD:-0}" != "1" ]]; then
  pnpm build
else
  echo "SKIP_BUILD=1: a reutilizar o build existente."
fi

exec pnpm start
