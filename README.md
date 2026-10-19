# CapCapacity — Plataforma B2B de Partilha de Capacidade

Plataforma B2B que liga empresas com **capacidade disponível** (produção, armazenamento, equipamentos, etc.) a empresas que **precisam dessa capacidade**.

> **Estado atual: Fase 1 (estrutura do projeto).** A aplicação base arranca com i18n (pt/en), health check e Docker. O modelo de dados, autenticação e domínio seguem nas fases seguintes. O desenho está consolidado em [`docs/`](./docs/README.md).

## Stack

**Next.js (App Router) + TypeScript · React Server/Client Components · tRPC · Prisma · Better Auth · PostgreSQL 18 · Tailwind CSS + shadcn/ui · next-intl · Biome · pnpm · Docker**

## Começar por aqui

1. [`docs/README.md`](./docs/README.md) — índice e ordem de leitura.
2. [`docs/01-visao-geral.md`](./docs/01-visao-geral.md) — problema, âmbito e glossário.
3. [`docs/11-planeamento.md`](./docs/11-planeamento.md) — fases e primeiro objetivo concreto.

## Desenvolvimento

### Requisitos

- Node.js 20+ (LTS recomendado — ver `.nvmrc`)
- pnpm 9+
- Docker + Docker Compose

### Comandos

```bash
pnpm install          # instalar dependências
pnpm dev              # servidor de desenvolvimento (http://localhost:3000)
pnpm build            # build de produção
pnpm start            # servir o build
pnpm typecheck        # verificação de tipos (tsc --noEmit)
pnpm lint             # Biome (lint + formatação, sem escrever)
pnpm format           # Biome (formatação, escreve)
pnpm test             # testes unitários (Vitest)
pnpm test:e2e         # testes end-to-end (Playwright)
```

### Base de dados

A app funciona com **qualquer PostgreSQL**: local (Docker), um Postgres direto ou **Supabase**. A escolha é feita pelas variáveis `DATABASE_URL` (app, com pooling) e `DIRECT_URL` (CLI Prisma, ligação direta para migrações). Ver os três perfis em [`.env.example`](./.env.example).

```bash
cp .env.example .env      # escolhe o perfil (A local / B direto / C Supabase)
pnpm db:generate          # gera o cliente Prisma em src/generated/prisma
pnpm db:push              # aplica o schema (protótipo)
pnpm db:migrate           # cria/aplica migrações (dev)
pnpm db:deploy            # aplica migrações (produção)
pnpm db:studio            # explorar dados
```

O `/api/health` verifica também a ligação à base de dados (200 se OK, 503 se falhar).

> Os modelos de domínio são adicionados na Fase 2; nesta fase a configuração serve para testar a ligação a Supabase ou a um Postgres direto.

### Rotas

- `/pt` e `/en` — páginas (i18n **por URL**, ambos os locales com prefixo).
- `/` — redireciona para o locale do utilizador (fallback `pt`).
- `/api/health` — health check da aplicação.

### Docker

Em desenvolvimento usamos **apenas o PostgreSQL** em Docker; a app corre no host com `pnpm dev` (hot reload, sem rebuild).

```bash
docker compose up -d        # arranca só o PostgreSQL 18
pnpm db:generate            # gera o cliente Prisma
pnpm dev                    # app no host (http://localhost:3000)
```

O serviço `app` do Compose é **opt-in** (perfil `app`) e serve apenas para testar a imagem de produção:

```bash
docker compose --profile app up -d --build
```

O `Dockerfile` (multi-stage, `output: "standalone"`) é o usado no build de produção.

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

## Princípios em uma linha

Começar simples sem sacrificar segurança; monólito modular em Next.js; PostgreSQL como fonte de verdade; Prisma como acesso a dados com SQL explícito quando necessário; atributos configuráveis por categoria; matching determinístico antes de IA; autorização sempre no servidor; nunca expor contactos protegidos sem verificar o acesso.
