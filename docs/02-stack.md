# 02 — Stack Tecnológica

> Define **com que tecnologias** o projeto é construído, **porquê**, e o que fica deliberadamente de fora.

---

## 1. Resumo

A stack é **TypeScript full-stack numa única aplicação Next.js**: o App Router serve Server Components e Client Components, o tRPC define o contrato tipado entre UI e servidor, o Prisma acede ao PostgreSQL e o Better Auth trata de identidade, sessões e organizações. O objetivo é **menos peças móveis** e **tipos de ponta a ponta**, sem sacrificar segurança nem a modularidade do domínio.

---

## 2. Stack por camada

| Camada | Tecnologia | Papel |
|---|---|---|
| Framework | **Next.js (App Router)** | Rotas, Server Components, route handlers e build |
| Linguagem | **TypeScript** | Tipagem estática de ponta a ponta |
| UI | **React** | Server Components + Client Components |
| Contratos | **tRPC** | Procedures tipadas entre UI e servidor |
| Validação | **Zod** | Schemas de input partilhados |
| Data fetching no cliente | **TanStack Query** (via tRPC React) | Cache, estados de loading/erro |
| Acesso a dados | **Prisma** | Schema, client tipado, migrações |
| Base de dados | **PostgreSQL** | Fonte principal de verdade |
| Atributos flexíveis | **JSONB** (`Json` no Prisma) | Atributos variáveis de ofertas/necessidades |
| Autenticação | **Better Auth** | Contas, sessões, email, organizações |
| Estilos | **Tailwind CSS** | Utilitários e layout |
| Componentes | **shadcn/ui** | Componentes acessíveis (Base UI + Tailwind) |
| i18n | **next-intl** | Traduções, rotas por locale e formatação |
| Testes | **Vitest + Testing Library + Playwright** | Unitário, componentes e E2E |
| Qualidade | **Biome, `tsc --noEmit`** | Lint, formatação e segurança de tipos |
| Gestor de pacotes | **pnpm** | Instalação e scripts reprodutíveis |
| Ambiente | **Docker + Docker Compose** | Reprodutibilidade local |
| Versionamento | **Git** | Controlo de versões |

---

## 3. Aplicação e frontend

### 3.1 Next.js com App Router

**Porquê:** uma única aplicação serve páginas e lógica de servidor, com renderização no servidor por defeito, *code splitting* automático e integração nativa com React Server Components.

- **Server Components (RSC)** — páginas convencionais, listagens, detalhes e conteúdo público. Sem JavaScript de cliente desnecessário.
- **Client Components** — formulários dinâmicos, filtros interativos, tabelas complexas, matching e comparação. Declarados com `"use client"` apenas quando necessário.
- **Route handlers** — usados para o handler do Better Auth (`/api/auth/[...all]`) e para o endpoint tRPC (`/api/trpc/[trpc]`).

### 3.2 React Server Components vs. Client Components

Substitui a divisão entre páginas convencionais e interfaces dinâmicas:

| Critério | RSC (servidor) | Client Component |
|---|---|---|
| Páginas institucionais e de conta | ✅ | — |
| Listagens e detalhes | ✅ | — |
| Formulários dinâmicos por categoria | — | ✅ |
| Pesquisa avançada e filtros | — | ✅ |
| Resultados de matching | — | ✅ |
| Tabelas administrativas complexas | — | ✅ |

> **Regra:** não duplicar a mesma área do DOM entre RSC e Client Components; a interatividade começa num limite claro (`"use client"`).

### 3.3 Tailwind CSS + shadcn/ui

- **Tailwind** garante consistência de espaçamento, tipografia, cor e estados.
- **shadcn/ui** fornece componentes **copiados para o repositório** (o pacote `shadcn` fornece apenas o CSS base), construídos sobre **Base UI**, logo acessíveis e estilizáveis.
- A camada de tokens é definida em [09 — Frontend](./09-frontend.md#6-design-system).

### 3.4 Internacionalização (i18n)

**Porquê agora:** introduzir i18n desde o início evita reescrever componentes e mensagens mais tarde. O produto arranca com **`pt` (pt-PT)** como locale por omissão e **`en`**, mas a arquitetura está preparada para acrescentar locales.

| Tema | Decisão |
|---|---|
| Biblioteca | **`next-intl`** (suporte nativo a RSC, rotas e formatação) |
| Locales iniciais | `pt` (default) e `en` |
| Rotas | **Por URL**, com prefixo sempre (`/pt/...`, `/en/...`) |
| Mensagens | `messages/pt.json` e `messages/en.json`, organizadas por namespace |
| Formatação | Datas, números e moeda via `next-intl` (`Intl`) |
| Emails | Renderizados no locale do destinatário (`user.locale`) |
| Conteúdo | Conteúdo gerado por utilizadores **não** é traduzido automaticamente |
| Catálogo | Tradução de categorias/atributos é `Pós-MVP` ([06 §6.4](./06-modelo-de-dados.md#64-i18n-e-conteúdo)) |

**Regras:**

- Nenhuma string visível é escrita diretamente em componentes.
- Erros de API são **códigos**; a UI traduz (`errors.<code>`).
- O locale faz parte do contexto do pedido, não de cada input tRPC.

---

## 4. Backend

### 4.1 tRPC

**Porquê:** com uma única aplicação TypeScript, o tRPC dá contratos **tipados automaticamente** sem gerar clientes nem manter um ficheiro OpenAPI. O compilador apanha divergências entre UI e servidor.

**Como se organiza:**

- `src/server/api/trpc.ts` — inicialização, contexto e *procedure builders* (`publicProcedure`, `protectedProcedure`, `organizationProcedure`, `adminProcedure`).
- `src/server/api/routers/*` — routers por domínio (`offer`, `need`, `category`, `match`, `billing`, `admin`).
- `src/server/api/root.ts` — composição do `appRouter`.
- `src/server/api/caller.ts` — *caller* para uso em Server Components.

**O que fica fora do tRPC:** autenticação e gestão de organizações usam diretamente o **Better Auth** (client no browser, API no servidor). Ver [07 — API](./07-api.md#3-autenticação-e-organizações).

### 4.2 Zod

- Todos os inputs de procedures são validados com Zod.
- Os schemas são partilhados entre servidor e formulários (`z.infer`).
- A validação de **forma** acontece na procedure; a validação de **negócio** (ex.: atributos por categoria) acontece no serviço.

---

## 5. Base de dados

### 5.1 PostgreSQL

Fonte principal de verdade. Modelo **híbrido**:

- **Colunas relacionais** para dados estáveis e consultados frequentemente (`id`, `organizationId`, `categoryId`, `status`, timestamps).
- **`JSONB`** para atributos variáveis por categoria (ex.: `materials`, `monthlyCapacity`, `certifications`).

### 5.2 Prisma (ORM v7)

**Porquê:** schema declarativo, client tipado, migrações versionadas e boa integração com TypeScript e Next.js.

Na v7 o Prisma é **Rust-free** e usa **driver adapters**: o acesso ao PostgreSQL passa pelo `pg` através de `@prisma/adapter-pg`, e a configuração do CLI vive em `prisma.config.ts` (não no `datasource`).

| Tarefa | Comando |
|---|---|
| Gerar/regenerar o client | `pnpm db:generate` |
| Criar/alterar migração (dev) | `pnpm db:migrate` |
| Aplicar migrações (produção) | `pnpm db:deploy` |
| Aplicar o schema sem migração (protótipo) | `pnpm db:push` |
| Inspecionar dados | `pnpm db:studio` |

**Ligações (local / direto / Supabase):**

- `DATABASE_URL` — usada pela **aplicação** (com pooling em Supabase, porta 6543).
- `DIRECT_URL` — usada pelo **CLI** para migrações/introspeção (ligação direta, porta 5432).
- Em Postgres local ou direto, ambas as variáveis apontam para o mesmo servidor.

**Quando usar SQL explícito:** índices `GIN`, constraints que o Prisma não expresse, ou consultas que exijam otimização — sempre via migração SQL.

### 5.3 Bases de dados suportadas

Qualquer PostgreSQL serve:

- **Local** — contentor `db` do Docker Compose (host na porta 5433).
- **Direto** — servidor PostgreSQL próprio/gerido.
- **Supabase** — PostgreSQL gerido; a app usa o pooler (Supavisor) e o CLI usa a ligação direta.

### 5.4 Migrações

Versionadas em `prisma/migrations/`. Na v7, `migrate dev` **não** corre `generate` nem o *seed* automaticamente; correr `pnpm db:generate` e o seed explicitamente. Detalhe em [06 §9](./06-modelo-de-dados.md#9-migrações).

### 5.5 Capacidades reservadas para o futuro

`GIN` para `JSONB`, índices específicos de matching, `PostGIS` (geoespacial) e `pgvector` (semântica) **não** entram na primeira versão — ver [06](./06-modelo-de-dados.md#7-índices) e [12](./12-decisoes-abertas.md).

---

## 6. Autenticação e organizações (Better Auth)

**Porquê:** evita reimplementar primitivas sensíveis (hashing, sessões, tokens, verificação de email, recuperação) e oferece um plugin de organizações alinhado com o modelo multi-tenant do produto.

| Necessidade | Better Auth |
|---|---|
| Registo/login por email e palavra-passe | ✅ |
| Sessões em base de dados com cookie seguro | ✅ |
| Verificação de email | ✅ |
| Recuperação de palavra-passe | ✅ |
| Rate limiting | ✅ |
| Organizações, membros, convites e papéis | ✅ (organization plugin) |
| 2FA / SSO | plugins (Pós-MVP / Futuro) |

**Notas de desenho:**

- A empresa do produto é a `organization` do Better Auth; os dados de perfil adicionais vivem em `company_profiles` ([06 §4](./06-modelo-de-dados.md#4-modelo-de-dados)).
- Papéis `owner`, `admin`, `member`, `viewer` configurados no *access control*.
- O hashing de palavras-passe é gerido pelo Better Auth (algoritmo seguro por omissão); não é implementado à mão.

---

## 7. Infraestrutura e Docker

| Ferramenta | Uso |
|---|---|
| **Docker** | Ambiente reproduzível e imagem de produção |
| **Docker Compose** | Orquestração local (app + PostgreSQL) |
| **Git** | Controlo de versões |

### 7.1 Desenvolvimento

O Compose serve **apenas a base de dados**; a app corre no host:

```bash
docker compose up -d     # só o PostgreSQL 18
pnpm dev                 # app no host, com hot reload
```

**Porquê:** evita reconstruir a imagem a cada alteração e o problema da "imagem velha" (o contentor continuar a servir código antigo). O `docker-compose.yml` define:

- `db` — PostgreSQL 18 com `healthcheck` e volume persistente (host na porta 5433).
- `app` — **opt-in** via perfil `app`, só para testar a imagem de produção (`docker compose --profile app up -d --build`).

### 7.2 Imagem de produção

- **Build multi-stage** com **pnpm** (`pnpm install --frozen-lockfile`): dependências → build → runtime mínimo.
- `next.config.ts` com `output: "standalone"`.
- Copiar para o runtime: `.next/standalone`, `.next/static`, `public` e os **motores do Prisma** (`node_modules/.prisma` + `@prisma/client`).
- Utilizador **não-root** e `NODE_ENV=production`.
- `NEXT_TELEMETRY_DISABLED=1`.
- Healthcheck em `/api/health`.
- Migrações aplicadas com `prisma migrate deploy` num passo de *release* (não no arranque de cada réplica, para evitar corridas).
- Segredos injetados em runtime; **nunca** *baked* na imagem.

**Deliberadamente fora:** Kubernetes, `Redis`, microserviços, *service mesh*, filas distribuídas. Serão reconsiderados apenas com necessidade real (ver [11 §6 — O que não fazer agora](./11-planeamento.md#6-o-que-não-fazer-agora)).

---

## 8. Ferramentas de desenvolvimento (propostas)

| Objetivo | Ferramenta |
|---|---|
| Tipos | `tsc --noEmit` |
| Lint/format | Biome (lint + formatação) |
| Gestor de pacotes | pnpm |
| Testes unitários/integração | Vitest |
| Componentes | Testing Library |
| E2E | Playwright |
| Base de dados de teste | PostgreSQL dedicado ou Testcontainers ([D24](./12-decisoes-abertas.md#d24-estratégia-de-base-de-dados-de-teste)) |
| Migrações | Prisma Migrate |
| Seed | `prisma/seed.ts` |
| i18n | `next-intl` + ficheiros `messages/*.json` |

> A lista definitiva e as versões exatas são fixadas na Fase 1 do [planeamento](./11-planeamento.md).

---

## 9. Versões mínimas (proposta)

| Tecnologia | Versão mínima proposta |
|---|---|
| Node.js | 20 LTS+ |
| Next.js | 16+ (App Router) |
| React | 19+ |
| TypeScript | 5.x |
| PostgreSQL | 18+ |
| Prisma | 6+ |
| Better Auth | 1.x |
| next-intl | 3+ |
| pnpm | 9+ |
| Docker | 24+ |

> Fixar versões exatas no início da implementação (`package.json`, `docker-compose.yml`, `.nvmrc`).

---

## 10. Deliberadamente fora da stack

| Tecnologia | Por que não agora |
|---|---|
| Go / pgx / sqlc | Substituídos por Next.js + Prisma |
| REST + OpenAPI | Contrato interno é tRPC; API pública fica para depois |
| HTMX | RSC cobre páginas convencionais |
| Vite | Next.js tem build próprio |
| Autenticação caseira | Delegada ao Better Auth |
| Redux / estado global pesado | TanStack Query + estado local chegam |
| Kubernetes | Complexidade operacional sem necessidade inicial |
| Redis | Otimização prematura |
| Microserviços | Contraria o monólito modular |
| LLM por omissão no matching | Matching determinístico primeiro |
| Tradução automática de conteúdo | Conteúdo é apresentado no idioma em que foi escrito |

---

## 11. Critérios para rever a stack

Rever esta decisão se surgir:

- **Necessidade de API pública** → avaliar uma camada REST/OpenAPI por cima dos serviços.
- **Necessidade de geoespacialidade complexa** → avaliar PostGIS.
- **Necessidade real de pesquisa semântica** → avaliar pgvector + serviço de IA.
- **Novos locales** → confirmar estratégia de tradução de catálogo ([D28](./12-decisoes-abertas.md#d28-tradução-de-conteúdo)).
- **Gargalo comprovado** → avaliar cache/Redis.
- **Limite do runtime Node** → avaliar serviços dedicados para partes específicas.

Cada revisão deve ser registada em [12 — Decisões abertas](./12-decisoes-abertas.md).

---

## 12. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [06 — Modelo de dados](./06-modelo-de-dados.md) · [07 — API](./07-api.md) · [09 — Frontend](./09-frontend.md)
- [10 — Segurança](./10-seguranca.md) · [12 — Decisões abertas](./12-decisoes-abertas.md)
