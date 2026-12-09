# CapCapacity — Plataforma B2B de Partilha de Capacidade

Plataforma B2B que liga empresas com **capacidade disponível** (produção, armazenamento, equipamentos, etc.) a empresas que **precisam dessa capacidade**.

> Este repositório é a **app autenticada** (`app.capcapacity.tech`). O site público — landing, ajuda e páginas legais — vive no projeto separado `capcapacity-site` (`capcapacity.com`).

> **Estado atual: Sprints 0–6 concluídos; pesquisa lexical em produção e vector search em avaliação.** Autenticação, empresas/equipas, ofertas, necessidades, matching, mercado reservado a utilizadores autenticados, contactos protegidos, email transacional, administração/legal, preparação para produção e a revisão de UX/dados (mercado vs. correspondências, publicação e filtros server-side) estão implementados. A pesquisa híbrida (Fase 1 local) está tecnicamente validada, mas a relevância aguarda julgamentos no *golden set*; a decisão está registada no [ADR 0001](./docs/adr/0001-vector-search.md). Execução e gates em [docs/18](./docs/18-execucao-paralela.md), [docs/19](./docs/19-melhorias-ux-dados.md) e [docs/16](./docs/16-plano-de-execucao.md). O desenho está consolidado em [`docs/`](./docs/README.md).

## Stack

**Next.js (App Router) + TypeScript · React Server/Client Components · tRPC · Prisma · Better Auth · PostgreSQL 18 · Tailwind CSS + shadcn/ui · next-intl · Biome · pnpm · Docker**

## Começar por aqui

1. [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md) — pôr a app a correr na tua máquina.
2. [`docs/README.md`](./docs/README.md) — índice e ordem de leitura.
3. [`docs/01-visao-geral.md`](./docs/01-visao-geral.md) — problema, âmbito e glossário.
4. [`docs/11-planeamento.md`](./docs/11-planeamento.md) — fases e primeiro objetivo concreto.
5. [`docs/16-plano-de-execucao.md`](./docs/16-plano-de-execucao.md) — plano de trabalho por sprint, com prioridades e critérios de aceitação.

## Desenvolvimento

> **Primeira vez no projeto?** Segue o guia passo a passo em [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md).

### Requisitos

- Node.js 20+ (LTS recomendado — ver `.nvmrc`)
- pnpm 9+
- Docker + Docker Compose

### Comandos

```bash
pnpm install          # instalar dependências
pnpm dev              # app de desenvolvimento (http://localhost:3000)
pnpm dev:all          # app + site público (http://localhost:3000 + :3001)
pnpm local:up         # BD Docker + MailDev + migrações + seed + build + start
pnpm build            # build de produção (Turbopack)
pnpm start            # servir o build standalone (carrega o .env)
pnpm clean            # limpar .next (necessário após mover/apagar páginas)
pnpm typecheck        # verificação de tipos (tsc --noEmit)
pnpm lint             # Biome (lint + formatação, sem escrever)
pnpm format           # Biome (formatação, escreve)
pnpm test             # testes unitários (Vitest, sem base de dados)
pnpm test:integration # testes de integração (Vitest + PostgreSQL)
pnpm test:e2e         # testes end-to-end (Playwright)
pnpm verify           # lint + tipos + unitários + build
```

> O `build` usa Turbopack. O Tailwind v4 está ligado pelo loader `@tailwindcss/turbopack` em `next.config.ts`; compilar com `--webpack` produz CSS sem utilitários (a página de login fica só com a imagem). O workaround antigo para o bug de `next/font/google` no Next 16.4.2 já não é necessário no 16.4.6.

> `pnpm dev:all` assume o site público em `../capcapacity-site`. Se estiver noutro sítio, define `CAPCAPACITY_SITE_DIR=/caminho/para/capcapacity-site`.

### Base de dados

A app funciona com **qualquer PostgreSQL**: local (Docker), um Postgres direto ou **Supabase**. A escolha é feita pelas variáveis `DATABASE_URL` (app, com pooling) e `DIRECT_URL` (CLI Prisma, ligação direta para migrações). Ver os três perfis em [`.env.example`](./.env.example).

```bash
cp .env.example .env      # escolhe o perfil (A local / B direto / C Supabase)
pnpm db:generate          # gera o cliente Prisma em src/generated/prisma
pnpm db:migrate           # cria/aplica migrações (dev)
pnpm db:deploy            # aplica migrações (produção/Supabase)
pnpm db:push              # aplica o schema sem migração (protótipo)
pnpm db:seed              # catálogo inicial (categorias + atributos)
pnpm db:seed:mockups      # dados de demonstração (limpa dados de domínio — só em local/demo)
pnpm db:seed:reputation   # avaliações sintéticas para ver a reputação no market/matching (só em local)
pnpm db:studio            # explorar dados
```

O `/api/health` verifica também a ligação à base de dados (200 se OK, 503 se falhar). `/api/health/live` testa apenas o processo e `/api/health/ready` é o readiness com BD; ver [runbook](./docs/runbook.md#81-health-endpoints).

#### Como apontar para Supabase

1. Cria um projeto em [supabase.com](https://supabase.com) e abre **Settings → Database → Connection string**.
2. Copia as duas ligações:
   - **Transaction pooler** (porta `6543`) → `DATABASE_URL` (usada pela app).
   - **Direct connection** (porta `5432`) → `DIRECT_URL` (usada pelas migrações).
3. Põe as duas no `.env` com `?sslmode=require` no fim.
4. Aplica as migrações e o seed (usa `deploy`, não `migrate dev`, que precisa de uma *shadow database*):

```bash
pnpm db:deploy
pnpm db:seed      # opcional
pnpm dev
```

> No Prisma 7 (driver adapter) **não** é preciso `?pgbouncer=true`. Se vires erros de *prepared statements*, usa o **Session pooler** (porta 5432) também na `DATABASE_URL`.

> Os modelos de domínio são adicionados na Fase 2; nesta fase a configuração serve para testar a ligação a Supabase ou a um Postgres direto.

### Rotas

- `/pt` e `/en` — páginas (i18n **por URL**, ambos os locales com prefixo).
- `/` — redireciona para o locale do utilizador (fallback `pt`).
- `/api/health` — health check completo (processo + BD).
- `/api/health/live` — liveness (só processo).
- `/api/health/ready` — readiness (processo + BD).

### Docker

Em desenvolvimento usamos **por omissão apenas o PostgreSQL** em Docker; a app corre no host com `pnpm dev` (hot reload, sem rebuild). O MailDev é opcional:

```bash
docker compose up -d        # arranca o PostgreSQL 18
pnpm db:generate            # gera o cliente Prisma
pnpm dev                    # app no host (http://localhost:3000)

# Opcional: verificação/reset/convites numa caixa local
docker compose --profile mail up -d
# UI: http://localhost:1080 · SMTP: localhost:1025
```

Para usar o MailDev com o `pnpm dev`, define `EMAIL_PROVIDER=smtp`, `EMAIL_SMTP_HOST=localhost`, `EMAIL_SMTP_PORT=1025` no `.env` e, se quiseres testar o bloqueio de login, `REQUIRE_EMAIL_VERIFICATION=true`. Ver [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md).

### Build de produção local

O build usa `output: "standalone"`, por isso `next start` não serve. Usa o wrapper (que carrega o `.env` e copia `public/` + `.next/static/` para dentro do standalone):

```bash
pnpm build
pnpm start          # http://localhost:3000

# Ou tudo de uma vez: PostgreSQL + MailDev + migrações + seed + build + start
pnpm local:up
```

O `pnpm local:up` arranca o MailDev e configura-o por omissão (`EMAIL_PROVIDER=smtp` em `localhost:1025`); os emails aparecem em <http://localhost:1080>. Sem MailDev, o `pnpm start` imprime os emails no terminal. `PORT=3100` e `SKIP_BUILD=1` são suportados.

## Produção

A app tem uma imagem de produção multi-stage (`Dockerfile`) com `output: "standalone"`, utilizador non-root, `HEALTHCHECK` e sem segredos/devDependencies. As migrações correm numa imagem `migrator` separada, com `prisma migrate deploy` — **nunca** `db push`.

```bash
# Imagem da app (o URL público é inlined no build; reconstrói por ambiente)
docker build --target runner \
  --build-arg NEXT_PUBLIC_APP_URL=https://app.capcapacity.tech \
  --build-arg NEXT_PUBLIC_SITE_URL=https://www.capcapacity.tech \
  -t capcapacity:local .

# Imagem de migrações
docker build --target migrator -t capcapacity:local-migrator .

# Migrar + arrancar (usa scripts/deploy.sh e espera por /api/health/ready)
ENV_FILE=.env.production scripts/deploy.sh capcapacity:local capcapacity:local-migrator
```

> `NEXT_PUBLIC_APP_URL` e `BETTER_AUTH_URL` têm de coincidir com o URL público. Se a imagem for construída com outro URL, as mutações autenticadas podem ser rejeitadas como origem não confiável — reconstrói a imagem por ambiente.

- **Release:** `prisma migrate deploy` antes de arrancar a app; a imagem de runtime recusa `RUN_MIGRATIONS=true`.
- **Health:** `/api/health/live` (processo), `/api/health/ready` (BD) e `/api/health` (contrato completo).
- **Observabilidade:** logs JSON com `requestId` e redação de PII; error tracking opcional via `SENTRY_DSN` (sem SDK).
- **Segurança:** CSP conservadora (sem `unsafe-eval` em produção), HSTS em produção, `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy` e `Permissions-Policy`; `x-powered-by` desativado. Ver [docs/10](./docs/10-seguranca.md) e [docs/runbook.md](./docs/runbook.md).
- **Backups/restauro, staging, rollback e rate limiting:** procedimento completo no [runbook de produção](./docs/runbook.md).

> O rate limiting de mutações é em memória (60/min por utilizador) e assume **uma instância**; antes de escalar horizontalmente, migrar para PostgreSQL/Redis ([D25](./docs/12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting)).

## Estrutura da documentação

| Documento | Conteúdo |
|---|---|
| [01 — Visão geral](./docs/01-visao-geral.md) | Problema, âmbito, atores, glossário, riscos |
| [02 — Stack](./docs/02-stack.md) | Tecnologias e justificações |
| [03 — Arquitetura](./docs/03-arquitetura.md) | Monólito modular Next.js, módulos, fronteiras |
| [04 — Princípios de implementação](./docs/04-principios-implementacao.md) | Convenções TypeScript, tRPC, Prisma, testes, DoD |
| [05 — Funcionalidades](./docs/05-funcionalidades.md) | Catálogo de features (MVP vs. depois) |
| [06 — Modelo de dados](./docs/06-modelo-de-dados.md) | Prisma, Better Auth, JSONB, índices, migrações |
| [07 — API](./docs/07-api.md) | tRPC, procedures, erros, paginação |
| [08 — Matching](./docs/08-matching.md) | Candidatos, scoring, explicações |
| [09 — Frontend](./docs/09-frontend.md) | App Router, RSC vs Client, páginas, design system |
| [10 — Segurança](./docs/10-seguranca.md) | Better Auth, sessões, autorização, isolamento |
| [11 — Planeamento](./docs/11-planeamento.md) | Fases, marcos, critérios de saída |
| [12 — Decisões abertas](./docs/12-decisoes-abertas.md) | O que falta decidir e quando |
| [13 — Revisão de consistência](./docs/13-revisao-consistencia.md) | Registo das passagens de revisão |
| [16 — Plano de execução](./docs/16-plano-de-execucao.md) | Sprints, critérios de aceitação e backlog |
| [Runbook de produção](./docs/runbook.md) | Deploy, rollback, backups/restauro, staging e observabilidade |

## Princípios em uma linha

Começar simples sem sacrificar segurança; monólito modular em Next.js; PostgreSQL como fonte de verdade; Prisma como acesso a dados com SQL explícito quando necessário; atributos configuráveis por categoria; matching determinístico antes de IA; autorização sempre no servidor; nunca expor contactos protegidos sem verificar o acesso.
