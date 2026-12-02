#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${CAPCAPACITY_APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
SITE_DIR="${CAPCAPACITY_SITE_DIR:-$APP_DIR/../capcapacity-site}"

if [[ ! -d "$SITE_DIR" ]]; then
  echo "Site público não encontrado em: $SITE_DIR" >&2
  echo "Define CAPCAPACITY_SITE_DIR=/caminho/para/capcapacity-site" >&2
  exit 1
fi

if [[ ! -d "$APP_DIR/node_modules" || ! -d "$SITE_DIR/node_modules" ]]; then
  echo "Dependências em falta. Corre 'pnpm install' em ambos os projetos." >&2
  exit 1
fi

pids=()

kill_tree() {
  local pid=$1

  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    kill_tree "$child"
  done

  kill "$pid" 2>/dev/null || true
}

cleanup() {
  trap - INT TERM EXIT
  for pid in "${pids[@]}"; do
    kill_tree "$pid"
  done
  wait 2>/dev/null || true
}

trap cleanup INT TERM EXIT

echo "App:  http://localhost:3000/pt"
echo "Site: http://localhost:3001/pt"
echo "Ctrl+C termina os dois."
echo

(cd "$APP_DIR" && exec pnpm dev) &
pids+=("$!")

(cd "$SITE_DIR" && exec pnpm dev) &
pids+=("$!")

# Se um dos dois terminar (ou falhar), o trap encerra o outro.
wait -n
status=$?
cleanup
exit "$status"
