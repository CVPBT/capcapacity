#!/usr/bin/env bash
#
# Deploy de uma instância única da CapCapacity com Docker.
#
# Uso:
#   scripts/deploy.sh <imagem> [imagem-migrator]
#   scripts/deploy.sh --rollback
#
# Variáveis:
#   ENV_FILE          ficheiro de ambiente do contentor (default: .env.production)
#   CONTAINER_NAME    nome do contentor (default: capcapacity-app)
#   PORT              porta publicada no host (default: 3000)
#   BIND_ADDRESS      endereço de bind (default: 0.0.0.0; usa 127.0.0.1 atrás de proxy)
#   HEALTH_PATH       endpoint de readiness (default: /api/health/ready)
#   HEALTH_TIMEOUT    segundos à espera do readiness (default: 90)
#   MIGRATE_IMAGE     imagem com Prisma CLI; por omissão <repo>-migrator:<tag>
#   SKIP_MIGRATIONS   true para saltar migrate deploy (default: false)
#   PREVIOUS_IMAGE    imagem a restaurar em --rollback
#   PULL_IMAGE        true para docker pull antes do deploy (default: false)
#
# O ficheiro de ambiente nunca é impresso. As migrações usam
# `prisma migrate deploy` (nunca `db push`) e correm antes de arrancar a app.

set -euo pipefail

APP_NAME="${APP_NAME:-capcapacity}"
CONTAINER_NAME="${CONTAINER_NAME:-capcapacity-app}"
ENV_FILE="${ENV_FILE:-.env.production}"
PORT="${PORT:-3000}"
BIND_ADDRESS="${BIND_ADDRESS:-0.0.0.0}"
HEALTH_PATH="${HEALTH_PATH:-/api/health/ready}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-90}"
SKIP_MIGRATIONS="${SKIP_MIGRATIONS:-false}"
PULL_IMAGE="${PULL_IMAGE:-false}"

usage() {
  sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'
}

fail() {
  echo "ERRO: $*" >&2
  exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi

ROLLBACK=false
if [[ "${1:-}" == "--rollback" ]]; then
  ROLLBACK=true
  shift
fi

APP_IMAGE="${1:-${APP_IMAGE:-}}"
MIGRATE_IMAGE="${2:-${MIGRATE_IMAGE:-}}"

if [[ "$ROLLBACK" == "true" ]]; then
  APP_IMAGE="${PREVIOUS_IMAGE:-}"
  SKIP_MIGRATIONS=true
  [[ -n "$APP_IMAGE" ]] || fail "--rollback exige PREVIOUS_IMAGE=<imagem anterior>."
fi

[[ -n "$APP_IMAGE" ]] || {
  usage
  fail "indica a imagem da app (ou define APP_IMAGE)."
}

if [[ -z "${MIGRATE_IMAGE:-}" ]]; then
  if [[ "$APP_IMAGE" =~ ^(.+):([^/:]+)$ ]]; then
    MIGRATE_IMAGE="${BASH_REMATCH[1]}-migrator:${BASH_REMATCH[2]}"
  else
    MIGRATE_IMAGE="${APP_IMAGE}-migrator"
  fi
fi

command -v docker >/dev/null 2>&1 || fail "docker não está instalado."
command -v curl >/dev/null 2>&1 || fail "curl não está instalado."
[[ -f "$ENV_FILE" ]] || fail "ficheiro de ambiente não encontrado: $ENV_FILE"

if [[ "$PULL_IMAGE" == "true" ]]; then
  echo "==> A descarregar $APP_IMAGE"
  docker pull "$APP_IMAGE"
  if [[ "$SKIP_MIGRATIONS" != "true" ]]; then
    docker pull "$MIGRATE_IMAGE"
  fi
fi

# Guarda a imagem atual para rollback automático se o novo contentor falhar.
PREVIOUS_RUNNING_IMAGE="$(
  docker inspect --format '{{.Config.Image}}' "$CONTAINER_NAME" 2>/dev/null || true
)"

if [[ "$SKIP_MIGRATIONS" != "true" ]]; then
  echo "==> Migrações (prisma migrate deploy)"
  docker run --rm \
    --env-file "$ENV_FILE" \
    -e RUN_MIGRATIONS=true \
    "$MIGRATE_IMAGE"
else
  echo "==> Migrações ignoradas (SKIP_MIGRATIONS=true)"
fi

start_container() {
  local image="$1"
  docker run -d \
    --name "$CONTAINER_NAME" \
    --restart unless-stopped \
    --env-file "$ENV_FILE" \
    -e PORT=3000 \
    -e HOSTNAME=0.0.0.0 \
    -p "${BIND_ADDRESS}:${PORT}:3000" \
    "$image" >/dev/null
}

wait_until_ready() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT))

  while (( SECONDS < deadline )); do
    if curl --fail --silent --show-error --max-time 5 \
      "http://127.0.0.1:${PORT}${HEALTH_PATH}" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done

  return 1
}

echo "==> A parar o contentor atual (se existir)"
docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true

echo "==> A arrancar $APP_IMAGE"
if ! start_container "$APP_IMAGE"; then
  fail "não foi possível arrancar o contentor."
fi

echo "==> À espera do readiness em http://127.0.0.1:${PORT}${HEALTH_PATH}"
if wait_until_ready; then
  echo "==> Deploy concluído: $APP_NAME em execução ($APP_IMAGE)."
  exit 0
fi

echo "ERRO: readiness não ficou saudável em ${HEALTH_TIMEOUT}s." >&2
echo "---- últimas linhas do contentor ----" >&2
docker logs --tail 100 "$CONTAINER_NAME" >&2 || true
docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true

if [[ -n "$PREVIOUS_RUNNING_IMAGE" ]]; then
  echo "==> A restaurar a imagem anterior: $PREVIOUS_RUNNING_IMAGE" >&2
  if start_container "$PREVIOUS_RUNNING_IMAGE" && wait_until_ready; then
    echo "==> Rollback automático concluído." >&2
  else
    echo "ERRO: o rollback automático também falhou; intervenção manual necessária." >&2
  fi
fi

exit 1
