# 13 — Revisão de Consistência

> Registo das passagens de revisão efetuadas sobre toda a documentação, dos problemas encontrados e das correções aplicadas. Serve de *checksum* do estado do desenho.

---

## 1. Objetivo

Garantir que os documentos de `docs/`:

1. Não se contradizem.
2. Usam **terminologia única**.
3. Têm **referências cruzadas válidas** (ficheiros existentes e âncoras corretas).
4. Cobrem integralmente o plano original.
5. Deixam explícito o que ainda não está decidido.

---

## 2. Metodologia

| Verificação | Como foi feita |
|---|---|
| Links e âncoras | Verificação automática de todos os links relativos e âncoras `#…` contra os títulos reais |
| Rastreabilidade com o plano | Correspondência secção-a-secção ([docs/README §7](./README.md#7-rastreabilidade-com-o-plano-original)) |
| Terminologia | Pesquisa global de termos-chave e comparação com o glossário ([01 §8](./01-visao-geral.md#8-glossário)) |
| Coerência de dados | Modelos Prisma, tabelas, estados e códigos de erro comparados entre documentos |
| Coerência de âmbito | Funcionalidades `MVP` vs. `Pós-MVP` vs. `Futuro` comparadas entre [05](./05-funcionalidades.md) e [11](./11-planeamento.md) |
| Precedência | Regras de conflito definidas em [docs/README §4](./README.md#4-regras-de-precedência-resolução-de-conflitos) |

**Nota técnica:** as âncoras seguem a convenção do GitHub (*slug* em minúsculas, pontuação removida, cada espaço convertido individualmente em `-`). Daí nomes como `#3-etapa-1--filtros-obrigatórios` (com dois hífenes, por causa do travessão entre as palavras).

---

## 3. Revisão 1 — documentação inicial (2026-10-18)

Âmbito: desenho inicial em Go + HTMX + React/Vite + REST/OpenAPI.

**Problemas encontrados e resolvidos**

| # | Problema | Resolução |
|---|---|---|
| 1 | Âncoras de fase inconsistentes | Fases passaram a `### Fase N` |
| 2 | Secção "O que não fazer agora" referenciada mas inexistente | Secção criada |
| 3 | Referências erradas às secções do matching | Corrigidas |
| 4 | Âncora de `F-NEED-04` com um hífen em falta | Corrigida |
| 5 | Escala das pontuações ambígua | Padronizada em `0–1` |
| 6 | Módulo `categories` ausente do plano | Adicionado |
| 7 | Âncora do primeiro objetivo incorreta | Corrigida |

**Resultado:** 0 links/âncoras inválidos; sem contradições conhecidas.

---

## 4. Revisão 2 — mudança de stack (2026-10-18)

Âmbito: substituição de **Go + pgx/sqlc + REST/OpenAPI + HTMX + auth caseira** por **Next.js + TypeScript + tRPC + Prisma + Better Auth**.

### 4.1 Alterações estruturais

| Tema | Antes | Depois |
|---|---|---|
| Aplicação | Go + templates | Next.js App Router (uma app) |
| Contrato | REST + OpenAPI | tRPC |
| Acesso a dados | pgx + sqlc | Prisma + Prisma Migrate |
| Autenticação | Caseira (Argon2id, sessões, tokens) | Better Auth |
| Organizações | `companies` + `memberships` | `organization` + `member` + `company_profiles` |
| Frontend | HTMX + React/Vite | RSC + Client Components |
| Validação | Manual + regras SQL | Zod |
| Identificadores | `snake_case` na API | `camelCase` em TS/API; tabelas `snake_case` |
| Chave de tenant | `company_id` | `organizationId` |

### 4.2 Problemas encontrados e resolvidos

| # | Problema | Documentos afetados | Resolução |
|---|---|---|---|
| 1 | Referências a Go, pgx, sqlc e HTMX em todos os documentos | todos | Reescrita para Next.js/Prisma/Better Auth |
| 2 | API descrita como REST/OpenAPI | 02, 03, 05, 07, 11 | [07](./07-api.md) reescrito como tRPC |
| 3 | Modelo de dados com `users`/`companies`/`memberships` próprios | 01, 05, 06, 10 | Substituído pelo schema Better Auth + `company_profiles` |
| 4 | `company_id` como fronteira de tenant | 03, 06, 10 | Passou a `organizationId` |
| 5 | Papéis e convites descritos como implementação própria | 05, 10 | Delegados no plugin de organizações |
| 6 | Hashing descrito como Argon2id obrigatório | 02, 10 | Delegado no Better Auth; Argon2id só por requisito |
| 7 | Sessões descritas como implementação própria | 06, 10 | `session` do Better Auth; D7 resolvida |
| 8 | Migrações descritas com Goose/golang-migrate | 02, 04, 06, 11 | Prisma Migrate; D1 resolvida |
| 9 | Frontend dividido em HTMX/Vite | 01, 02, 03, 05, 09, 11 | App Router: RSC vs Client Components |
| 10 | Códigos de erro em `problem+json` | 04, 07, 10 | `TRPCError` com catálogo de códigos |
| 11 | Paginação `page/per_page` | 07 | Paginação por cursor |
| 12 | Decisões abertas obsoletas (D1, D2, D3, D6, D7) | 12 | Marcadas como resolvidas; novas D21–D26 |
| 13 | Âncora de documentação em 04 (`§12` vs `§13`) | docs/README | Corrigida para `§13` |

### 4.3 Verificações que passaram

- **Terminologia:** "empresa" e "organização" usados de forma consistente; o glossário explica a correspondência.
- **Papéis:** `owner`, `admin`, `member`, `viewer` idênticos em [01](./01-visao-geral.md), [05](./05-funcionalidades.md), [06](./06-modelo-de-dados.md) e [10](./10-seguranca.md).
- **Estados:** `DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED` coerentes entre [05](./05-funcionalidades.md) e [06](./06-modelo-de-dados.md).
- **Contactos nas correspondências:** coerente entre [06](./06-modelo-de-dados.md), [08](./08-matching.md) e [10](./10-seguranca.md).
- **Fronteiras de módulos:** sem ciclos em [03 §5](./03-arquitetura.md#5-regras-de-dependência-entre-módulos).
- **Âmbito:** tudo o que está `Pós-MVP`/`Futuro` em [05](./05-funcionalidades.md) está fora dos critérios de saída do MVP em [11](./11-planeamento.md).
- **Regra crítica de segurança:** "nunca expor contactos em payloads públicos; só na correspondência da contraparte" repetida sem contradição em [07](./07-api.md), [08](./08-matching.md) e [10](./10-seguranca.md).
- **Links e âncoras:** 0 problemas na verificação automática.

---

## 5. Revisão 3 — i18n, Docker e versões (2026-10-18)

Âmbito: acrescentar **i18n** (`next-intl`, `pt`/`en`) e **Docker** como parte explícita da stack, atualizar para **PostgreSQL 18** e **Next.js 16+** (`proxy.ts`).

### 5.1 Alterações

| Tema | Alteração |
|---|---|
| Stack | `next-intl` adicionado; Docker detalhado (multi-stage, `standalone`, não-root) |
| Estrutura | `src/app/[locale]`, `src/i18n/`, `messages/`, `src/proxy.ts` |
| Dados | `user.locale`; `categories.translations` e `attribute_definitions.translations` (`JSONB`) |
| Matching | Explicações por `labelKey`/códigos em vez de frases traduzidas |
| API | `locale` no contexto; erros por código; emails no locale do destinatário |
| Funcionalidades | Novo épico `I18N` (F-I18N-01..04) |
| Planeamento | i18n e Docker na Fase 1; emails localizados na Fase 3; catálogo traduzido `Pós-MVP` |
| Decisões | Novas D27 (i18n), D28 (tradução de conteúdo), D29 (imagem Docker) |
| Versões | PostgreSQL 18 (antes 16); Next.js 16+ com `proxy.ts` (antes `middleware.ts`) |

### 5.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | Frases de explicação do matching guardadas como texto | Passaram a `labelKey` + parâmetros, traduzidos na UI |
| 2 | Uso de `middleware.ts`, obsoleto no Next.js 16+ | Substituído por `proxy.ts` |
| 3 | PostgreSQL 16 nas versões e no Compose | Atualizado para PostgreSQL 18 |
| 4 | Rota de exemplo sem locale | Atualizada (`/pt/app/...`) |
| 5 | i18n listado como fora de âmbito | Passou a dentro do âmbito (UI `pt`/`en`) |

### 5.3 Verificações

- 0 links/âncoras inválidos.
- Terminologia de i18n consistente (`locale`, `labelKey`, `messages/`).
- Fronteira de tenant e papéis inalterados (`organizationId`, `owner`/`admin`/`member`/`viewer`).

---

## 6. Revisão 4 — Biome, pnpm e i18n por URL (2026-10-18)

Âmbito: substituir **ESLint + Prettier por Biome**, adotar **pnpm** e confirmar o **i18n por URL** (`/pt` e `/en`, ambos com prefixo).

### 6.1 Alterações

| Tema | Alteração |
|---|---|
| Qualidade | **Biome** (lint + formatação) substitui ESLint + Prettier |
| Pacotes | **pnpm** como gestor único; `--frozen-lockfile` no CI e no Docker |
| i18n | Rotas **por URL** com prefixo em ambos os locales (`/pt`, `/en`) |
| Decisões | D21 (gestor de pacotes) resolvida: pnpm |

### 6.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | Stack e planeamento referenciavam ESLint/Prettier | Trocado por Biome em [02](./02-stack.md), [04](./04-principios-implementacao.md), [11](./11-planeamento.md) e [12](./12-decisoes-abertas.md) |
| 2 | Gestor de pacotes indefinido (D21) | Resolvido com **pnpm** |
| 3 | i18n podia sugerir prefixo opcional no locale por omissão | Explicitado prefixo **sempre** (`/pt`, `/en`) |

### 6.3 Verificações

- 0 links/âncoras inválidos.
- Nenhuma referência a ESLint/Prettier em texto ativo.

---

## 7. Revisão 5 — implementação da Fase 1 (2026-10-18)

Âmbito: criar a base do projeto (Next.js 16, pnpm, Biome, `next-intl`, shadcn/ui, Docker) e corrigir o que a implementação revelou desatualizado.

### 7.1 Alterações

| Tema | Alteração |
|---|---|
| Projeto | Next.js 16.4 (App Router), pnpm, Biome, Tailwind 4 + shadcn/ui |
| i18n | `next-intl` 4 com `pt`/`en` **por URL** (`localePrefix: "always"`) |
| Infra | `Dockerfile` multi-stage (`standalone`) + `docker-compose.yml` (PostgreSQL 18) |
| Qualidade | Vitest + Playwright; CI com lint, tipos, testes e build |
| shadcn/ui | A base atual usa **Base UI** (não Radix) |

### 7.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | Documentação referia shadcn/ui sobre Radix | Atualizado para Base UI em [02](./02-stack.md) e [09](./09-frontend.md) |
| 2 | shadcn/ui descrito como "não dependência de runtime" | Ajustado: o pacote `shadcn` fornece o CSS base ([02](./02-stack.md)) |
| 3 | `proxy.ts` (Next 16) em vez de `middleware.ts` | Confirmado na implementação (já refletido) |

### 7.3 Verificações

- `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` passam.
- `/`, `/pt`, `/en` e `/api/health` verificados em execução local e em contentor Docker.

---

## 8. Revisão 6 — ligação à base de dados (Supabase / PostgreSQL direto) (2026-10-19)

Âmbito: preparar o acesso a dados para funcionar com **Supabase** ou **PostgreSQL direto** (e local), com Prisma 7.

### 8.1 Alterações

| Tema | Alteração |
|---|---|
| Prisma | v7 **Rust-free** com driver adapter `@prisma/adapter-pg` |
| Configuração | `prisma.config.ts` (URL de migração via `DIRECT_URL`) |
| Cliente | gerado em `src/generated/prisma`; instanciação preguiçosa em `src/server/db/client.ts` |
| Ligações | perfis **local / direto / Supabase** em `.env.example` (`DATABASE_URL` + `DIRECT_URL`) |
| Módulo | ESM (`"type": "module"`) exigido pela v7 |
| Health | `/api/health` verifica a ligação (200/503) |
| Scripts | `db:generate`, `db:migrate`, `db:deploy`, `db:push`, `db:studio` |

### 8.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | Prisma 7 exige ESM e driver adapter | Adicionado `"type": "module"` e `@prisma/adapter-pg` |
| 2 | `url`/`directUrl` no `datasource` deprecados na v7 | Movidos para `prisma.config.ts` |
| 3 | `DIRECT_URL` ausente podia falhar no `generate`/build | Fallback para `DATABASE_URL` no config |
| 4 | Health expunha o erro do Prisma | Mensagem genérica; erro só em log fora de produção |

### 8.3 Verificações

- `/api/health` → 200 com BD acessível; 503 com BD inacessível.
- `prisma db execute` (CLI) liga via `prisma.config.ts`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` passam.

---

## 9. Revisão 7 — só a base de dados no Compose (2026-10-19)

Âmbito: tirar a app do Compose no dia a dia; passar o serviço `app` a perfil opt-in.

### 9.1 Alterações

| Tema | Alteração |
|---|---|
| Compose | `docker compose up -d` arranca **só** o PostgreSQL; `app` atrás do perfil `app` |
| Dev | app no host com `pnpm dev` (hot reload, sem rebuild) |
| Produção | `Dockerfile` + `docker compose --profile app up -d --build` |
| Docs | README e [02 §7.1](./02-stack.md#71-desenvolvimento) atualizados |

### 9.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | `up -d` sem `--build` servia código antigo (imagem velha) | App saiu do fluxo de desenvolvimento |
| 2 | Rebuild obrigatório a cada alteração de código | Dev passa a usar `pnpm dev` |

### 9.3 Verificações

- `docker compose up -d` levanta só o `db`.
- `docker compose --profile app up -d --build` levanta db + app.

---

## 10. Revisão 8 — removido o Dockerfile (2026-10-19)

Âmbito: remover a imagem de produção da app até haver decisão de alojamento; o Compose fica só com o PostgreSQL.

### 10.1 Alterações

| Tema | Alteração |
|---|---|
| Docker | Removidos `Dockerfile` e `.dockerignore`; `docker-compose.yml` só com `db` |
| Next.js | Removido `output: "standalone"` do `next.config.ts` |
| Decisões | [D29](./12-decisoes-abertas.md#d29-imagem-docker-da-app--removida) reformulada como removida |
| Docs | [02 §7](./02-stack.md#7-infraestrutura-e-ambiente), [03](./03-arquitetura.md), [04 §15.2](./04-principios-implementacao.md#152-ambiente-local-e-deploy), [11](./11-planeamento.md) e README |

### 10.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | Segundo caminho de execução sem decisão de alojamento (YAGNI) | `Dockerfile` removido |
| 2 | `output: "standalone"` sem uso | Removido da configuração |

### 10.3 Verificações

- `docker compose up -d` levanta só o `db`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` passam.

---

## 11. Revisão 9 — Fase 2: schema, migração, seed e testes (2026-10-19)

Âmbito: implementar a Fase 2 (modelo de dados, primeira migração, seed e testes de integração).

### 11.1 Alterações

| Tema | Alteração |
|---|---|
| Schema | Better Auth (gerado com `auth generate`) + domínio (`uuid`, `Timestamptz`, `JsonB`) |
| Migração | `prisma/migrations/…_init` criada e aplicada |
| Seed | `prisma/seed.ts` (categorias + atributos) e script `db:seed` |
| Testes | Integração contra PostgreSQL real (ignorados sem `DATABASE_URL`) |
| Cliente | `src/server/db/client.ts` (factory) + `src/server/db/index.ts` (guard `server-only`) |
| Supabase | documentado: `DATABASE_URL` (pooler 6543) + `DIRECT_URL` (direta 5432) e `db:deploy` |

### 11.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | `@better-auth/cli` deprecado (arrastava Prisma 5) | Usado o novo CLI `auth generate` |
| 2 | `auth generate` não resolve `server-only` | Guard movido para `src/server/db/index.ts`; `client` importável |
| 3 | `pnpm install` falhava por builds ignorados | `better-sqlite3: false` e `esbuild: true` no `pnpm-workspace.yaml` |
| 4 | Schema do Better Auth divergia do descrito em [06](./06-modelo-de-dados.md) | Alinhado com o CLI e documentado |

### 11.3 Verificações

- `pnpm db:migrate` (`init`) aplicou; `pnpm db:seed` criou as categorias e atributos.
- `pnpm test` → 5/5 (3 i18n + 2 integração).
- `pnpm lint`, `pnpm typecheck` e `pnpm build` passam.

---

## 12. Revisão 10 — Fase 3: autenticação e organizações (2026-10-19)

Âmbito: ligar o Better Auth (registo, login/logout, sessões, verificação/recuperação, organizações) e o fluxo do marco M1.

### 12.1 Alterações

| Tema | Alteração |
|---|---|
| Better Auth | Config com `nextCookies`, plugin de organizações, `user.locale` e `trustedOrigins` em dev |
| Rota | `src/app/api/auth/[...all]/route.ts` |
| Cliente | `src/lib/auth-client.ts` |
| Sessão | `src/server/auth/session.ts` (`getSession`, `requireSession`) |
| Emails | `src/server/platform/email.ts` (log em dev) |
| UI | páginas `entrar`, `registar`, `recuperar`, `redefinir-palavra-passe`, `conta`, `onboarding` |
| i18n | namespaces `Nav`, `Auth`, `Account`, `Onboarding` |
| Hook | criação de `company_profiles` ao criar organização |

### 12.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | `useSearchParams` exige `<Suspense>` (Cache Components) | Página de reset envolve o formulário em `Suspense` |
| 2 | Área autenticada não pode ser pré-renderizada | `export const instant = false` no layout `(app)` |
| 3 | Falso positivo de a11y no `label` do shadcn | Override do Biome para `src/components/ui/**` |
| 4 | `MISSING_OR_NULL_ORIGIN` ao correr fora da 3000 | `trustedOrigins` inclui localhost `3000`–`3002` fora de produção |

### 12.3 Verificações

- Fluxo M1 por curl: sign-up → get-session → organization/create (`owner`) → `company_profiles` criado → organização ativa.
- `/pt/conta` sem sessão → 307 para `/pt/entrar`; com sessão → 200.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (5/5) e `pnpm build` passam.

---

## 13. Revisão 11 — área `(app)` com Partial Prerendering (2026-10-19)

Âmbito: trocar `instant = false` por PPR (`Suspense`) e mover o gate de autenticação para o proxy.

### 13.1 Alterações

| Tema | Alteração |
|---|---|
| Rendering | Área `(app)` passa de `ƒ (Dynamic)` para `◐ (Partial Prerender)` |
| `(app)/layout.tsx` | Shell estática + `Suspense` em volta da parte com sessão (`AppUser`) |
| `conta/page.tsx` | Conteúdo com sessão/BD dentro de `Suspense` |
| `src/proxy.ts` | Compõe `next-intl` + gate otimista (`getSessionCookie`) para `/conta` e `/onboarding` |
| Docs | [09 §8](./09-frontend.md#8-performance) e [10 §8](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas) |

### 13.2 Problemas encontrados e resolvidos

| # | Problema | Resolução |
|---|---|---|
| 1 | `instant = false` tornava a área dinâmica | Substituído por PPR com `Suspense` |
| 2 | `redirect()` durante *streaming* é frágil | Gate movido para o `src/proxy.ts` (antes do render) |
| 3 | Ficheiros corrompidos (bytes NUL) após reinício do servidor | `proxy.ts`, layout e página reescritos |

### 13.3 Verificações

- `/pt/conta` e `/en/onboarding` sem cookie → 307 para `/…/entrar`; com cookie → 200.
- Rotas `(app)` aparecem como `◐` no build.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (5/5) e `pnpm build` passam.

---

## 14. Revisão 12 — montagem do tRPC (2026-10-19)

Âmbito: montar o tRPC (contexto, procedures, routers, handler e cliente) e ligar o `organizationProcedure`.

### 14.1 Alterações

| Tema | Alteração |
|---|---|
| tRPC | `src/server/api/trpc.ts` (contexto + `publicProcedure`/`protectedProcedure`/`organizationProcedure` e `assertRole`) |
| Routers | `me` (`me.get`) e `organization` (`profile`, `updateProfile`) |
| Handler | `/api/trpc/[trpc]` (`fetchRequestHandler`) |
| Caller | `src/server/api/caller.ts` (RSC) |
| Cliente | `src/lib/trpc/react.tsx` + provider no layout `[locale]` |
| Serialização | `superjson` (a serialização de `Decimal` fica para a Fase 5 — D23) |
| Dependências | `@trpc/server`, `@trpc/client`, `@trpc/react-query`, `@tanstack/react-query`, `superjson`, `zod` |

### 14.2 Verificações

- `GET /api/trpc/me.get` com cookie → 200 `{ user, activeOrganizationId, role: "owner" }`.
- `/pt/conta` mostra o papel (via caller) e mantém o gate do proxy (sem cookie → 307).
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (5/5) e `pnpm build` passam.

---

## 15. Revisão 13 — Fase 3 concluída: access control, convites e isolamento (2026-10-19)

Âmbito: fechar os itens pendentes da Fase 3.

### 15.1 Alterações

| Tema | Alteração |
|---|---|
| Access control | `owner`/`admin`/`member`/`viewer` em `src/lib/auth/access.ts` (partilhado servidor/cliente) |
| Convites | Página `equipa` (listar, convidar, alterar papel, remover) e `aceitar-convite/[id]` |
| Emails | Convite enviado com link localizado (`/pt/aceitar-convite/<id>`) |
| Isolamento | Testes com contexto forjado: sem sessão, sem associação e `viewer` sem permissão |
| Prisma | `getPrisma` tolera ausência de `DATABASE_URL` em testes unitários (`VITEST`) |

### 15.2 Verificações

- Convite criado com papel `viewer`, aceite por outro utilizador; `me.get` devolve `viewer`.
- Email do convite no log, com link `/pt/aceitar-convite/<id>`.
- `/pt/equipa` responde 200 (com sessão); o gate do proxy mantém-se.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (8/8) e `pnpm build` passam.

---

## 16. Revisão 14 — Fase 4: ofertas e necessidades (2026-10-19)

Âmbito: publicar ofertas e necessidades com atributos flexíveis validados por categoria.

### 16.1 Alterações

| Tema | Alteração |
|---|---|
| Validação | `validateAttributes` por tipo/regras (obrigatório, min/max, options) e testes |
| Routers | `category.list/attributes`, `offer.*` e `need.*` (create/update/archive/listMine/listPublic/byId) |
| Serviços | `offers` e `needs` com isolamento por `organizationId` e verificação de papel |
| UI | formulário dinâmico por categoria + listagens `app/ofertas` e `app/necessidades` |
| Proxy | segmento `app` adicionado às rotas protegidas |

### 16.2 Verificações

- Oferta válida criada com atributos em `JSONB`; oferta sem atributo obrigatório → `BAD_REQUEST`.
- Necessidade criada e listada.
- `viewer` não pode criar ofertas (teste de isolamento).
- `/pt/app/ofertas` e `/pt/app/necessidades` 200 com sessão; 307 sem sessão.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (14/14) e `pnpm build` passam.

---

## 17. Revisão 15 — uma empresa por utilizador (2026-10-19)

Âmbito: impor a regra de produto “uma empresa por utilizador”.

### 17.1 Alterações

| Tema | Alteração |
|---|---|
| Criação | `allowUserToCreateOrganization` bloqueia a segunda empresa |
| Convites | `beforeAddMember` e `beforeAcceptInvitation` bloqueiam quem já tem empresa |
| UI | onboarding e aceitar convite mostram aviso + link para a conta |
| Docs | [F-TEAM-05](./05-funcionalidades.md#f-team-05--múltiplas-empresas-por-utilizador--pós-mvp) marcado como restrição atual |

### 17.2 Verificações

- 1ª empresa → 200; 2ª empresa → 403.
- Convidado **sem** empresa aceita → 200; convidado **com** empresa → 400 com mensagem.
- Testes e2e `one-company.spec.ts` (2/2).

---

## 18. Revisão 16 — P1 segurança (2026-10-19)

Âmbito: CSRF no tRPC, rate limiting de mutações e validação de ambiente.

### 18.1 Alterações

| Tema | Alteração |
|---|---|
| CSRF tRPC | `Origin` validado em mutações + rejeição de `sec-fetch-site: cross-site` |
| Origens | módulo partilhado `src/lib/auth/origins.ts` (Better Auth + tRPC) |
| Rate limiting | limiter em memória: 60 mutações/min por utilizador nas procedures protegidas |
| Env | `src/env.ts` (Zod) + `src/instrumentation.ts` exige variáveis em produção |
| Testes | origem, rate limit e CSRF (20 unitários, 9 e2e) |

### 18.2 Verificações

- Mutação com `Origin` externo → 403; com a origem da app → não 403.
- `pnpm lint`, `typecheck`, `test` (20/20), e2e (9/9) e `build` passam.

---

## 19. Decisões de coerência adotadas

| Tema | Decisão |
|---|---|
| Escala das pontuações | `Decimal(4,3)` em `0–1`; percentagem apenas na apresentação |
| Serialização | `camelCase` em TS/API; tabelas `snake_case` via `@@map` |
| Lint/formatação | **Biome** (sem ESLint/Prettier) |
| Gestor de pacotes | **pnpm** (`--frozen-lockfile` no CI/Docker) |
| Moeda/idioma | `pt` (default) e `en`; datas em ISO 8601 UTC |
| i18n | Strings só em `messages/`; explicações e erros por chave/código |
| Formato de erro | `TRPCError` com `code` estável ([07 §4](./07-api.md#4-erros)) |
| Terminologia `matching` | Mantida em inglês como termo canónico; "compatibilidade" para a medida |
| Numeração de documentos | Prefixos `01`–`13` para ordem de leitura estável |
| Empresa vs. organização | "Empresa" é o termo de produto; `organization` é a implementação |

---

## 20. Matriz de rastreabilidade cruzada

Como os documentos se referenciam (simplificado; setas = "referencia"):

```mermaid
graph TD
    R[docs/README] --> V[01 Visão geral]
    R --> S[02 Stack]
    V --> A[03 Arquitetura]
    S --> A
    A --> P[04 Princípios]
    P --> F[05 Funcionalidades]
    F --> D[06 Modelo de dados]
    F --> M[08 Matching]
    D --> API[07 API tRPC]
    A --> FE[09 Frontend]
    P --> SEC[10 Segurança]
    M --> BILL[05/08 Monetização]
    SEC --> BILL
    A --> PLAN[11 Planeamento]
    PLAN --> DEC[12 Decisões abertas]
    DEC --> A
    R --> REV[13 Revisão]
```

Todas as setas acima correspondem a links válidos verificados.

---

## 21. Limitações desta revisão

- Verifica **coerência documental**, não comportamento em execução (não há código).
- Não avalia qualidade das decisões de produto/mercado (ex.: modelo de preços).
- O schema Prisma é uma **proposta**; a implementação pode ajustar campos, mantendo os princípios.
- O schema do Better Auth pode variar com a versão; a configuração real deve ser gerada/validada na Fase 3.
- A escala `0–1` e o formato de `explanation` são convenções internas; alterá-los exige atualizar [06](./06-modelo-de-dados.md) e [08](./08-matching.md) em conjunto.
- As traduções iniciais (`pt`/`en`) são **propostas**; os textos finais e a revisão linguística são trabalho de produto.

---

## 22. Quando repetir esta revisão

Repetir sempre que:

- Um documento for alterado de forma estrutural (novas secções/renumeração).
- Uma decisão aberta ([12](./12-decisoes-abertas.md)) for tomada e promovida.
- Uma fase do [planeamento](./11-planeamento.md) terminar.
- Antes de iniciar a implementação de uma nova fase.

**Registo:**

| Data | Versão | Âmbito | Resultado |
|---|---|---|---|
| 2026-10-18 | 1 | Documentação inicial (Fase 0) | 7 problemas encontrados e resolvidos |
| 2026-10-18 | 2 | Mudança para Next.js + tRPC + Prisma + Better Auth | 13 problemas encontrados e resolvidos; 0 links/âncoras inválidos |
| 2026-10-18 | 3 | i18n (`next-intl`), Docker, PostgreSQL 18, Next.js 16+ (`proxy.ts`) | 5 problemas encontrados e resolvidos; 0 links/âncoras inválidos |
| 2026-10-18 | 4 | Biome (sem ESLint/Prettier), pnpm, i18n por URL (`/pt`, `/en`) | 3 problemas encontrados e resolvidos; 0 links/âncoras inválidos |
| 2026-10-18 | 5 | Implementação da Fase 1 (Next.js 16, i18n, Docker, shadcn/Base UI) | 3 problemas encontrados e resolvidos; lint/tipos/testes/build verdes |
| 2026-10-19 | 6 | Ligação à base de dados (Prisma 7, Supabase / direto / local) | 4 problemas encontrados e resolvidos; health verificado com e sem BD |
| 2026-10-19 | 7 | Compose passa a servir só a base de dados (app opt-in) | 2 problemas encontrados e resolvidos |
| 2026-10-19 | 8 | Removido o `Dockerfile` (imagem da app adiada até haver alojamento) | 2 problemas encontrados e resolvidos; checks verdes |
| 2026-10-19 | 9 | Fase 2: schema (Better Auth + domínio), migração `init`, seed e testes de integração | 4 problemas encontrados e resolvidos; 5/5 testes verdes |
| 2026-10-19 | 10 | Fase 3: Better Auth ligado (auth, sessões, organizações) + fluxo M1 | 4 problemas encontrados e resolvidos; checks verdes |
| 2026-10-19 | 11 | Área `(app)` com Partial Prerendering (sem `instant = false`) | 3 problemas encontrados e resolvidos; checks verdes |
| 2026-10-19 | 12 | tRPC montado (contexto, procedures, routers, handler, cliente) | verificado por HTTP e por page; checks verdes |
| 2026-10-19 | 13 | Fase 3 concluída: access control, convites/equipa e testes de isolamento | 8/8 testes; checks verdes |
| 2026-10-19 | 14 | Fase 4: ofertas/necessidades (validação, routers, formulário dinâmico, listagens) | 14/14 testes; checks verdes |
| 2026-10-19 | 15 | Uma empresa por utilizador (criação e convites bloqueados no servidor) | 2/2 e2e; checks verdes |
| 2026-10-19 | 16 | P1 segurança: CSRF no tRPC, rate limiting e validação de env | 20/20 unitários, 9/9 e2e; build verde |

---

## 23. Documentos relacionados

- [docs/README](./README.md) · [12 — Decisões abertas](./12-decisoes-abertas.md) · [11 — Planeamento](./11-planeamento.md)
