# CapCapacity

**Plataforma B2B que liga empresas com capacidade disponível a empresas que precisam dessa capacidade.**

[![CI](https://github.com/CVPBT/capcapacity/actions/workflows/ci.yml/badge.svg)](https://github.com/CVPBT/capcapacity/actions/workflows/ci.yml)
[![Licença: proprietária](https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-red)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)](https://www.typescriptlang.org)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220)](https://pnpm.io)

[App](https://app.capcapacity.tech) · [Site](https://www.capcapacity.tech) · [Documentação](./docs/README.md) · [Contribuir](./CONTRIBUTING.md) · [Segurança](./SECURITY.md)

> Este repositório contém a **app autenticada** (`app.capcapacity.tech`). O site público — landing, ajuda e páginas legais — vive no projeto separado `capcapacity-site` (`www.capcapacity.tech`).

## O que é

A CapCapacity é um mercado B2B de capacidade produtiva. Uma empresa publica a capacidade que tem disponível — produção, armazenagem, equipamento ou serviços — e outra publica a capacidade de que precisa. A plataforma encontra correspondências, explica a pontuação e só revela os contactos depois de ambas as partes aceitarem os termos.

**Para quem:** PMEs industriais, oficinas, armazenistas e prestadores de serviços que têm capacidade subutilizada ou precisam de capacidade pontual.

## Estado atual

O MVP autenticado está implementado e publicado em `https://app.capcapacity.tech`. Inclui:

- contas, empresas/equipas, papéis, convites e verificação de email;
- ofertas e necessidades com atributos configuráveis por categoria;
- mercado, pesquisa lexical e matching com pontuação e explicação;
- contactos protegidos e negócios geridos (introduções, termos, comissão e feedback);
- administração da plataforma, páginas legais, emails transacionais e health checks;
- deploy contínuo na Vercel, migrações controladas e runbook de operação.

A pesquisa lexical está em produção. A pesquisa híbrida (lexical + vetorial) foi validada tecnicamente na Fase 1, mas a relevância ainda está em avaliação no *golden set* — a decisão e os critérios estão no [ADR 0001](./docs/adr/0001-vector-search.md). O estado detalhado vive em [docs/18](./docs/18-execucao-paralela.md) e [docs/19](./docs/19-melhorias-ux-dados.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict |
| API | tRPC 11, Zod, superjson |
| Autenticação | Better Auth (sessões, organizações, convites, verificação de email) |
| Dados | PostgreSQL 18 + pgvector, Prisma 7 com driver adapter |
| UI | Tailwind CSS 4, shadcn/ui, Base UI, lucide-react |
| i18n | next-intl (`pt` e `en`, por URL) |
| Email | Resend ou SMTP (MailDev em desenvolvimento) |
| Pesquisa | Full-text search em PostgreSQL; embeddings opcionais via Cloudflare Workers AI |
| Qualidade | Biome, Vitest, Playwright, GitHub Actions |
| Infra | Vercel, Supabase/PostgreSQL, Docker Compose para desenvolvimento local |

## Começar por aqui

1. [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md) — pôr a app a correr na tua máquina.
2. [`docs/README.md`](./docs/README.md) — índice e ordem de leitura.
3. [`docs/01-visao-geral.md`](./docs/01-visao-geral.md) — problema, âmbito e glossário.
4. [`docs/03-arquitetura.md`](./docs/03-arquitetura.md) — arquitetura e fronteiras dos módulos.
5. [`docs/runbook.md`](./docs/runbook.md) — deploy, rollback, backups e observabilidade.

## Desenvolvimento

### Requisitos

- Node.js 20+ (recomendado 24 — ver [`.nvmrc`](./.nvmrc));
- pnpm 9+ (o projeto fixa a versão em `packageManager`);
- Docker + Docker Compose.

### Setup rápido

```bash
corepack enable
pnpm install
cp .env.example .env

# Gera o segredo de autenticação e cola-o em BETTER_AUTH_SECRET
openssl rand -base64 32
```

Depois, com o PostgreSQL local:

```bash
docker compose up -d db
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

A app fica em <http://localhost:3000>. Para carregar o cenário de demonstração
(24 empresas, mercado preenchido e matching), corre `pnpm db:seed:mockups` —
**atenção:** este comando limpa os dados de domínio.

### Um comando

```bash
pnpm local:up
```

Arranca PostgreSQL + MailDev, aplica migrações, faz seed, compila e serve o build
standalone. Os emails ficam em <http://localhost:1080>. Para parar, `Ctrl+C`.

> `pnpm dev:all` também arranca o site público, assumindo que ele está em
> `../capcapacity-site`. Define `CAPCAPACITY_SITE_DIR` se estiver noutro sítio.

### Scripts

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento em `localhost:3000` |
| `pnpm dev:all` | App + site público em `:3000` e `:3001` |
| `pnpm local:up` | PostgreSQL + MailDev + migrações + seed + build + start |
| `pnpm build` | Build de produção (Turbopack + standalone) |
| `pnpm start` | Serve o build standalone (carrega o `.env`) |
| `pnpm verify` | Lint + tipos + testes unitários + build |
| `pnpm lint` / `pnpm format` | Biome (verificação / formatação) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Testes unitários (Vitest, sem base de dados) |
| `pnpm test:integration` | Testes de integração (PostgreSQL) |
| `pnpm test:e2e` | Testes end-to-end (Playwright) |
| `pnpm db:generate` | Gera o cliente Prisma em `src/generated/prisma` |
| `pnpm db:migrate` | Cria/aplica migrações em desenvolvimento |
| `pnpm db:deploy` | Aplica migrações em produção (`prisma migrate deploy`) |
| `pnpm db:seed` | Catálogo inicial (categorias + atributos) |
| `pnpm db:seed:mockups` | Dados de demonstração (limpa dados de domínio) |
| `pnpm db:seed:reputation` | Avaliações sintéticas para ver a reputação |
| `pnpm demo:reset` / `pnpm demo:verify` | Recria e valida o cenário de demonstração |
| `pnpm licenses:generate` | Regenera `THIRD_PARTY_NOTICES.md` |

### Base de dados

A app funciona com **qualquer PostgreSQL**: local (Docker), um Postgres direto
ou **Supabase**. A escolha é feita por `DATABASE_URL` (app, com pooling) e
`DIRECT_URL` (CLI Prisma, ligação direta para migrações). Os três perfis estão
documentados no [`.env.example`](./.env.example).

```bash
pnpm db:generate
pnpm db:migrate      # desenvolvimento
pnpm db:deploy       # produção/Supabase
pnpm db:studio       # explorar dados
```

No Supabase, usa a **Transaction pooler** (porta 6543) em `DATABASE_URL` e a
**Direct connection** (porta 5432) em `DIRECT_URL`, ambas com
`?sslmode=require`. Detalhe em [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md).

### Rotas principais

| Rota | Descrição |
|---|---|
| `/pt`, `/en` | Aplicação (i18n por URL) |
| `/market` | Mercado de ofertas e necessidades |
| `/matches` | Correspondências da empresa |
| `/company/*` | Publicações, equipa, conta e negócios |
| `/admin/*` | Administração da plataforma (allowlist) |
| `/api/trpc/*` | API tRPC |
| `/api/auth/*` | Better Auth |
| `/api/health`, `/api/health/live`, `/api/health/ready` | Health checks |
| `/api/cron/embeddings` | Cron de embeddings (autenticado) |

## Arquitetura

Monólito modular em Next.js: os **Route Handlers** e as **páginas RSC** chamam
routers tRPC, que delegam em módulos de domínio. O Prisma é a única porta de
acesso à base de dados; a autorização é sempre verificada no servidor.

```mermaid
flowchart LR
  B[Browser] --> N[Next.js App Router]
  N --> T[tRPC routers]
  T --> M[Módulos de domínio]
  M --> P[Prisma]
  P --> DB[(PostgreSQL 18 + pgvector)]
  N --> A[Better Auth]
  A --> DB
  M --> E[Email transacional]
  W[Cloudflare Worker cron] --> M
```

### Estrutura

```text
src/
  app/            # App Router: páginas, layouts e route handlers
  components/     # UI partilhada (shadcn/ui)
  features/       # Módulos de produto (auth, listings, matching, deals, ...)
  i18n/           # next-intl: routing, navegação e mensagens
  lib/            # auth, cliente tRPC, utilitários
  server/         # API tRPC, módulos de domínio e platform
prisma/           # schema, migrações e seeds
docs/             # documentação de produto, engenharia e operação
e2e/              # testes Playwright
scripts/          # operações locais, deploy e avaliação
cloudflare/       # worker de embeddings
```

As fronteiras e convenções estão em [`docs/03-arquitetura.md`](./docs/03-arquitetura.md)
e [`docs/04-principios-implementacao.md`](./docs/04-principios-implementacao.md).

## Documentação

| Documento | Conteúdo |
|---|---|
| [00 — Primeiros passos](./docs/00-primeiros-passos.md) | Setup local e resolução de problemas |
| [01 — Visão geral](./docs/01-visao-geral.md) | Problema, âmbito, atores e glossário |
| [03 — Arquitetura](./docs/03-arquitetura.md) | Monólito modular, módulos e fronteiras |
| [05 — Funcionalidades](./docs/05-funcionalidades.md) | Catálogo de features e prioridades |
| [06 — Modelo de dados](./docs/06-modelo-de-dados.md) | Prisma, Better Auth, JSONB e índices |
| [07 — API](./docs/07-api.md) | tRPC, procedures, erros e paginação |
| [08 — Matching](./docs/08-matching.md) | Candidatos, scoring e explicações |
| [10 — Segurança](./docs/10-seguranca.md) | Autenticação, autorização e isolamento |
| [16 — Plano de execução](./docs/16-plano-de-execucao.md) | Sprints, critérios de aceitação e backlog |
| [18 — Execução paralela](./docs/18-execucao-paralela.md) | Tarefas, workstreams e gates |
| [Runbook](./docs/runbook.md) | Deploy, rollback, backups, staging e observabilidade |

O índice completo, com todos os documentos e ADRs, está em [`docs/README.md`](./docs/README.md).

## Produção

O deploy é feito na **Vercel** a partir da branch `main`. A base de dados é um
PostgreSQL gerido (Supabase no ambiente atual). Cada pull request gera um
*preview deployment*; o merge em `main` promove para produção.

- **Build:** `pnpm build` (Next.js 16 + Turbopack). As variáveis `NEXT_PUBLIC_*` são inlined no build — alterá-las exige novo deploy.
- **Variáveis:** configuradas no projeto Vercel (`DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` e credenciais de email). Ver [`.env.example`](./.env.example) e o [runbook](./docs/runbook.md).
- **Migrações:** `pnpm db:deploy` (`prisma migrate deploy`) — **nunca** `db push`. O workflow [`Supabase migrations`](./.github/workflows/migrate-supabase.yml) aplica migrações pendentes em `main`; também pode ser corrido manualmente.
- **Rollback:** Vercel → *Deployments* → *Instant Rollback* para a versão anterior. Se a migração for incompatível, restaurar a base de dados a partir de backup/PITR (ver runbook).
- **Health:** `/api/health/live` (processo), `/api/health/ready` (BD) e `/api/health` (contrato completo).
- **Observabilidade:** logs JSON com `requestId` e redação de PII; error tracking opcional via `SENTRY_DSN`.
- **Segurança:** CSP conservadora, HSTS em produção, `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy` e `Permissions-Policy`; `x-powered-by` desativado.
- **Rate limiting:** em memória, 60/min por utilizador. Na Vercel podem existir várias instâncias, pelo que o limite é por instância — antes de confiar nele, migrar para PostgreSQL/Redis ou usar o WAF da plataforma ([D25](./docs/12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting)).

O procedimento completo — incluindo backups, restauro, staging e rollback — está
no [runbook de produção](./docs/runbook.md). O `docker-compose.yml` é apenas
para desenvolvimento local (PostgreSQL + MailDev); não é usado em produção.


## Segurança

Não abras issues públicas para vulnerabilidades. Usa o
[reporte privado do GitHub](https://github.com/CVPBT/capcapacity/security/advisories/new)
e segue a política em [`SECURITY.md`](./SECURITY.md).

- Nunca commites `.env` nem segredos; usa [`.env.example`](./.env.example) como referência.
- O repositório é público, mas o código é **proprietário** — a visualização não concede direito de reutilização.
- Se um segredo for exposto, revoga-o, roda-o e remove-o do histórico com apoio dos maintainers.

## Contribuir

Lê [`CONTRIBUTING.md`](./CONTRIBUTING.md) antes de abrir um PR. Em resumo:

```bash
pnpm install
pnpm verify          # lint + tipos + testes + build
```

- Usa branches curtas e commits convencionais (`feat:`, `fix:`, `docs:`, `chore:`).
- Abre um PR pequeno, com contexto e checklist preenchida.
- Alterações de schema exigem migração Prisma e revisão dos efeitos em produção.
- Texto visível ao utilizador passa sempre por `messages/pt.json` e `messages/en.json`.

## Licença

Copyright © 2026 CVPBT. **Todos os direitos reservados.**

Este repositório é público para consulta, mas o código, a documentação e os
restantes materiais são proprietários. Não é concedida qualquer licença de
utilização, cópia, modificação ou distribuição sem autorização escrita. Ver
[`LICENSE`](./LICENSE).

As dependências de terceiros mantêm as respetivas licenças, listadas em
[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
