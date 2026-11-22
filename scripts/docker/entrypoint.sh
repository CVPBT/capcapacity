#!/bin/sh
set -eu

# A imagem de runtime não inclui o Prisma CLI. As migrações correm como passo
# de release com a imagem `migrator` (ver docs/runbook.md). Falhar cedo é
# melhor do que servir tráfego com um schema desatualizado por engano.
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "ERRO: RUN_MIGRATIONS=true não é suportado na imagem de runtime." >&2
  echo "Usa a imagem migrator: docker run --rm --env-file <env> <imagem>-migrator" >&2
  exit 1
fi

exec node server.js
