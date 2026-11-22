#!/bin/sh
set -eu

# Imagem de release. `RUN_MIGRATIONS=false` permite reutilizar a imagem para
# tarefas pontuais sem aplicar migrações (ex.: diagnóstico).
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "A aplicar migrações Prisma (migrate deploy)..." >&2
  node node_modules/prisma/build/index.js migrate deploy
fi

if [ "$#" -gt 0 ]; then
  exec "$@"
fi
