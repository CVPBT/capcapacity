#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${DEMO_ENV_FILE:-.env.production}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Ficheiro de ambiente não encontrado: $ENV_FILE" >&2
  echo "Cria o ficheiro com DATABASE_URL e DIRECT_URL da Supabase." >&2
  exit 1
fi

echo "A carregar credenciais de $ENV_FILE"
exec node --env-file="$ENV_FILE" scripts/demo-reset-supabase.mjs
