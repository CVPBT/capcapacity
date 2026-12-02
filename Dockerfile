# syntax=docker/dockerfile:1

# Imagem de produção da CapCapacity.
#
# - `runner` (último stage / default): app Next.js em `output: "standalone"`,
#   non-root, sem devDependencies nem segredos.
# - `migrator`: imagem auxiliar com Prisma CLI para `prisma migrate deploy`
#   como passo de release (nunca `db push`). Ver docs/runbook.md.
#
# Exemplo:
#   docker build -t capcapacity:local .
#   docker build --target migrator -t capcapacity:local-migrator .
#   docker run --rm --env-file .env.production capcapacity:local-migrator

FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    HOME=/tmp \
    PATH=/pnpm:$PATH
RUN npm install --global pnpm@12.18.0 \
    && groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs
WORKDIR /app

# Runtime mínimo: sem pnpm, npm ou corepack; só Node + a app.
FROM node:24-bookworm-slim AS runtime
ENV NEXT_TELEMETRY_DISABLED=1 \
    HOME=/tmp
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs \
    && rm -rf /usr/local/lib/node_modules/npm \
      /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm \
      /usr/local/bin/npx \
      /usr/local/bin/corepack
WORKDIR /app

# Dependências completas (inclui devDependencies necessárias ao build).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* é inlined no build. Reconstrói a imagem por ambiente se estes
# valores mudarem (ver docs/runbook.md).
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3001
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN pnpm db:generate
# Valores de build (sem ligação real): o runtime recebe os seus próprios
# segredos e nada disto é copiado para a imagem final.
# O build usa webpack (workaround do bug de next/font no Turbopack).
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    DIRECT_URL=postgresql://build:build@127.0.0.1:5432/build \
    BETTER_AUTH_SECRET=build-only-secret-not-used-at-runtime-32 \
    BETTER_AUTH_URL=http://localhost:3000 \
    pnpm build

# Imagem de release: contém Prisma CLI + schema + migrações. Não serve a app.
FROM runtime AS migrator
ENV NODE_ENV=production
# O CLI do Prisma precisa de OpenSSL para detetar a plataforma corretamente.
RUN apt-get update \
    && apt-get install --yes --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY --chown=nextjs:nodejs --from=deps /app/node_modules ./node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts/docker/migrate-entrypoint.sh /usr/local/bin/migrate-entrypoint.sh
RUN chmod 0555 /usr/local/bin/migrate-entrypoint.sh
USER nextjs
ENTRYPOINT ["/usr/local/bin/migrate-entrypoint.sh"]

# Imagem final: apenas o output standalone + assets estáticos.
FROM runtime AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --chown=nextjs:nodejs scripts/docker/entrypoint.sh ./docker-entrypoint.sh
RUN chmod 0555 ./docker-entrypoint.sh

USER nextjs
EXPOSE 3000

# Liveness (não readiness): uma falha de BD não deve reiniciar o contentor.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

ENTRYPOINT ["./docker-entrypoint.sh"]
