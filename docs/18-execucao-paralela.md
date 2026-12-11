# 18 — Execução paralela: tarefas, workstreams e gates

> **Documento operacional.** Consolida **todas as tarefas pendentes** do [plano de execução](./16-plano-de-execucao.md) (Sprints 2–5) e da iniciativa de [pesquisa e vector search](./17-pesquisa-vector-search.md) (Fases 0–1) num único quadro, atribuído a **cinco workstreams paralelos**.
>
> **Data de referência:** 2026-11-22. **Estado:** Sprints 0–5 concluídos; **Sprint 6 (UX/dados) em [documento 19](./19-melhorias-ux-dados.md)**.
> **Regra de ouro:** este documento manda sobre a ordem de trabalho; os documentos 05–17 continuam a mandar sobre o desenho.
>
> **Atualização (2026-12-11):** o deploy passou a ser na Vercel; a imagem Docker e o job de CI `docker` foram removidos. As referências a Docker neste documento são históricas.

---

## 1. Ponto de partida verificado

| Verificação | Resultado (2026-11-22) |
|---|---|
| Branch de integração | `chore/stabilize` (base dos workstreams) |
| `pnpm lint` | ✅ 139 ficheiros, 0 erros |
| `pnpm typecheck` | ✅ 0 erros |
| `pnpm test` | ✅ 7 ficheiros, 27 testes |
| `pnpm test:integration` | ✅ 2 ficheiros, 8 testes (PostgreSQL local) |
| `pnpm build` | ✅ (workaround `--webpack`, ver Sprint 0) |
| PostgreSQL | ✅ `pgvector/pgvector:pg18` (vector 0.8.7, unaccent 1.1, pg_trgm 1.6) |
| Sprint 0 | ✅ fechado, exceto abrir PR/push |
| Sprint 1 | ✅ contactos protegidos e testes |
| Fases 0–6 do produto | ✅ implementadas (Fase 6 = contactos partilhados nas correspondências; sem limites de publicações) |
| Sprints 2–5 | ⬜ por executar |
| Pesquisa lexical (Fase 0) | ⬜ por executar |
| Pesquisa vetorial (Fase 1 local) | ⬜ por executar |

**Conclusão:** o produto está funcionalmente fechado no MVP autenticado. O que falta é (a) descoberta pública, (b) email de produção, (c) administração/legal, (d) preparação de produção e (e) pesquisa. Não há dívida vermelha conhecida no baseline.

---

## 2. Âmbito: o que entra e o que não entra

### Entra agora (tudo o que é acionável sem decisão humana pendente)

| Origem | Tarefas | Workstream |
|---|---|---|
| Sprint 2 — Descoberta pública | rotas públicas, shell, mercado, SEO, paginação, E2E | **A** |
| Pesquisa Fase 0 — lexical | extensões, FTS pt-PT, trigram, sinónimos, ranking, router, UI | **A** |
| Pesquisa Fase 1 — vector local | pgvector, embeddings, jobs, backfill, híbrido, avaliação | **B** |
| Sprint 3 — Email e auth de produção | adaptador, templates, locale, verificação, falhas | **C** |
| Sprint 4 — Admin, legal e suporte | guard, `/admin`, catálogo, moderação, legal, ajuda | **D** |
| Sprint 5 — Preparação para produção | Docker, CI, logs, health, headers, backups, runbook | **E** |

### Não entra agora (bloqueado por decisão, evidência ou âmbito)

| Item | Porquê | Onde está registado |
|---|---|---|
| Pagamentos, subscrições, faturação | D11/D12 sem decisão; pós-MVP | [16 §11](./16-plano-de-execucao.md#11-backlog-pós-mvp-não-iniciar-antes-do-sprint-5), [12](./12-decisoes-abertas.md) |
| Comparação/ajuste de pesos do matching | Sem volume; pós-MVP | F-MATCH-06/07 |
| Pesquisas guardadas, 2FA/SSO, múltiplas empresas, notificações de matches | Pós-MVP | [16 §11](./16-plano-de-execucao.md#11-backlog-pós-mvp-não-iniciar-antes-do-sprint-5) |
| PostGIS / raio real | Pós-MVP (D17) | [12](./12-decisoes-abertas.md#d17-postgis) |
| Extração de atributos com IA (caso C) | Projeto separado; revisão humana | [17 §14.3](./17-pesquisa-vector-search.md#143-caso-b--recall-semântico-no-matching) |
| Recall semântico no matching (caso B) | Piloto só com evidência de matches perdidos | [17 §14.3](./17-pesquisa-vector-search.md#143-caso-b--recall-semântico-no-matching) |
| Vector DB dedicado (Qdrant/Weaviate/Pinecone/etc.) | Fase 2 só com triggers de escala | [17 §15](./17-pesquisa-vector-search.md#15-rollout-faseado), ADR 0001 |
| Enviar PR/push para `main` | Sem credenciais/remote de trabalho neste ciclo | S0.5 |

---

## 3. Modelo de execução

### 3.1 Cinco worktrees, cinco bases de dados

Cada workstream trabalha isolado, com a sua branch, o seu worktree e a sua base de dados. Nada é merged automaticamente: a integração é feita pelo agente principal, por ordem, com os gates da §5.

| WS | Branch | Worktree | BD | Porta dev | Owner |
|---|---|---|---|---|---|
| **A** | `feat/public-discovery` | `../capcapacity-public-discovery` | `capcapacity_ws1` | 3001 | Descoberta + pesquisa lexical |
| **B** | `feat/vector-search` | `../capcapacity-vector-search` | `capcapacity_ws2` | 3002 | Vector search + avaliação |
| **C** | `feat/email-production` | `../capcapacity-email-production` | `capcapacity_ws3` | 3003 | Email + auth de produção |
| **D** | `feat/admin-legal` | `../capcapacity-admin-legal` | `capcapacity_ws4` | 3004 | Admin + legal + suporte |
| **E** | `chore/production-readiness` | `../capcapacity-production-readiness` | `capcapacity_ws5` | 3005 | Produção + CI + observabilidade |

**Regras de isolamento:**

- Cada agente só edita ficheiros do seu worktree; nunca o worktree principal nem os outros.
- Cada agente usa a sua BD (`DATABASE_URL`/`DIRECT_URL` próprios) e a sua porta; não reinicia o contentor PostgreSQL partilhado.
- Cada agente commita na sua branch, em commits pequenos e convencionais; **não** faz merge, rebase para `main`, push ou PR.
- Ficheiros partilhados (schema Prisma, `messages/*.json`, `env.ts`, `package.json`, `.env.example`) são editados com o mínimo de diff e sem reformatar. Os conflitos resolvem-se na integração.

### 3.2 Estado da execução

Atualizado em **2026-11-22**, após a integração de A–D:

| WS | Branch | Estado | Evidência |
|---|---|---|---|
| **A** | `feat/public-discovery` | ✅ integrado | 11 commits; mercado/detalhe públicos, `search.listings` lexical, sitemap/robots; 43 testes unitários + 16 de integração no worktree |
| **B** | `feat/vector-search` | ✅ integrado | 7 commits; 500 listagens embedadas em 55,2 s com e5-small local; híbrido p95 23,8 ms; relevância N/A (sem julgamentos) |
| **C** | `feat/email-production` | ✅ integrado | 4 commits; Resend + templates pt/en + verificação; 58 testes no worktree |
| **D** | `feat/admin-legal` | ✅ integrado | 4 commits; admin allowlist, categorias, moderação auditável, legal/ajuda; 42 unitários + 13 integração |
| **E** | `chore/production-readiness` | ✅ integrado | Docker runner/migrator, CI com PostgreSQL + E2E, CSP/HSTS, health, logs, runbook; smoke do contentor validado |

**Integração A+B+C+D+E:** branch de integração `integration/parallel-2026-11-22`, merge commits `7b3d2b67` (A), `ec4703c1` (B), `c1bef14c` (C), `5b46c46d` (D) e `380a8996` (E), integrada por fast-forward em `chore/stabilize`. Checks no merge: `pnpm lint` ✅, `pnpm typecheck` ✅ (após `pnpm clean`), `pnpm test` ✅ 146 testes, `pnpm test:integration` ✅ 35 testes, `pnpm build` ✅, `pnpm test:e2e` ✅ 19/19, `docker build` + smoke ✅. O híbrido foi ligado ao `search.listings` (RRF sobre a pesquisa lexical do A) e validado com um smoke local; a relevância continua N/A até haver julgamentos no golden set.

### 3.3 Ordem de integração

```
A (descoberta + lexical)
  └─► B (vector; rebase sobre A para ligar o híbrido)
        └─► C (email)
              └─► D (admin/legal)
                    └─► E (produção)
```

- **A primeiro** porque B depende do contrato de pesquisa e E depende das rotas finais.
- **B depois de A** para ligar `hybridSearch` ao `search.listings` e reutilizar o golden set.
- **C e D** são independentes; entram depois de A para reduzir conflitos em `messages/*`.
- **E por último**, porque o Docker/CI/health têm de refletir o estado final.
- Cada merge corre `pnpm lint && pnpm typecheck && pnpm test`; A/B/D com BD correm também `pnpm test:integration`. Build e E2E ficam para os gates de integração (poupa RAM durante o trabalho paralelo).

---

## 4. Quadro canónico de tarefas

> **Legenda:** `[ ]` por fazer · `[~]` em execução · `[x]` concluído. Esforço em dev-days é **E** (estimativa), não compromisso.
> **DoD transversal** (aplica-se a todas): testes verdes, `pt`+`en`, autorização no servidor, sem PII/segredos, docs atualizados, acessibilidade verificada.

### Workstream A — Descoberta pública + pesquisa lexical (Sprint 2 + Fase 0)

**Objetivo:** um visitante vê e indexa o mercado; a pesquisa passa a correr no servidor sobre todo o catálogo `ACTIVE`, com acentos, gralhas, sinónimos e ranking.

| ID | Tarefa | Ficheiros principais | Depende | Aceitação |
|---|---|---|---|---|
| **A1** | Mover mercado, detalhe de oferta/necessidade e perfil de empresa para `(public)`; shell público sem `requireSession`; header público com Entrar/Registar e link para o mercado | `src/app/[locale]/(public)/**`, `src/proxy.ts`, `src/components/shared/site-header.tsx` | — | `curl /pt/market` sem cookie devolve 200; `/pt/company/*` continua autenticado |
| **A2** | Tornar leitura pública: `offer.listPublic`, `need.listPublic`, `offer.byId`, `need.byId`, `company.bySlug` em `publicProcedure`, com projeção de campos públicos e só `ACTIVE` | `src/server/api/routers/{offer,need,company}.ts`, serviços respetivos | A1 | Visitante lê listagens/detalhe/empresa; payload não contém email/telefone/metadata |
| **A3** | Mercado público com tabs Ofertas/Necessidades; “Para ti” autenticado ou CTA de login; CTAs de publicar pedem sessão | `src/features/market/**`, `src/app/[locale]/(public)/market/**` | A2 | Visitante navega; “Para ti” e contacto levam a sign-in |
| **A4** | SEO: `generateMetadata` por publicação/empresa, Open Graph, canonical por locale, `sitemap.ts` e `robots.ts` coerentes | páginas públicas, `src/app/sitemap.ts`, `src/app/robots.ts` | A2 | Metadados corretos em pt/en; sitemap só com URLs públicas `ACTIVE`; rotas privadas `noindex` |
| **A5** | Paginação/“carregar mais” no mercado; filtros de categoria e ordenação no servidor; estado do filtro na URL | `public-listings.tsx`, router/serviço de pesquisa | A2 | 48+ itens acessíveis; URL partilhável; sem duplicados |
| **A6** | Migração SQL: `unaccent` + `pg_trgm`, wrapper `immutable_unaccent`, índices GIN FTS (título A, descrição B), trigram do título, índice categoria/status | `prisma/migrations/*_search_lexical/**` | — | `prisma migrate deploy` num limpo; `EXPLAIN` usa índice GIN |
| **A7** | Módulo `search`: normalização, stopwords, sinónimos por categoria, trigram para gralhas, ranking (`ts_rank_cd` + boost de título + recência), paginação, apenas `ACTIVE` | `src/server/modules/search/**` | A6 | “frigorifico” encontra “frigorífico”; “armazem frigorifico” encontra armazenagem; sem resultados fora de `ACTIVE` |
| **A8** | Router `search.listings({ kind, q, categoryId, cursor, limit, sort })` com Zod e DTOs públicos | `src/server/api/routers/search.ts`, `root.ts` | A7 | Contrato tipado; sem `embedding`/contactos; erro claro em input inválido |
| **A9** | UI: substituir `haystack.includes` por `search.listings`; debounce, estados de loading/erro/vazio, “carregar mais”; manter filtros secundários coerentes | `public-listings.tsx`, `messages/*` | A8 | Pesquisa cobre o catálogo, não só os 48 carregados; strings pt/en |
| **A10** | Testes: unitários de normalização/sinónimos; integração de acentos, gralhas, sinónimos, isolamento `ACTIVE`, paginação e regressão de contactos | `src/server/modules/search/**/*.test.ts`, `*.integration.test.ts` | A7/A8 | `pnpm test` e `pnpm test:integration` verdes |
| **A11** | E2E: visitante vê mercado e detalhe; é convidado a entrar para contacto; oferta `DRAFT` não aparece | `e2e/public-discovery.spec.ts` | A3/A9 | Spec escrito e verde no gate de integração |
| **A12** | Docs: 05, 07, 09, 10, 12 (D30 implementado), 16, 17 (Fase 0 estado) | docs | A1–A11 | Nenhum doc diz que o mercado exige login; schema do router documentado |

**Esforço E:** 8–11 dev-days. **Gate A:** visita anónima + pesquisa lexical + zero fugas de contacto. Se a Fase 0 não atingir nDCG ≥ 0,60 no golden set, fica registado como risco para B, mas a descoberta pública não bloqueia.

---

### Workstream B — Vector search Fase 1 local + avaliação (Fase 1)

**Objetivo:** validar a pesquisa vetorial no MVP, sem API externa, com `multilingual-e5-small` @384, índice exato e pipeline assíncrono em Postgres. Não altera o matching determinístico.

| ID | Tarefa | Ficheiros principais | Depende | Aceitação |
|---|---|---|---|---|
| **B1** | Confirmar pgvector no Compose e documentar setup; migração aditiva | `docker-compose.yml`, `prisma/migrations/*_vector_search/**` | — | `CREATE EXTENSION vector` idempotente; migração aplica em BD limpa |
| **B2** | Schema Prisma: `offer_embeddings`, `need_embeddings`, `embedding_jobs` (`Unsupported("vector")`, `model`, `modelRevision`, `dimensions`, `contentHash`, cascata, índices) | `prisma/schema.prisma`, migração | B1 | `prisma generate` + migrate verdes; Client não lê `embedding` |
| **B3** | `buildEmbeddingText`: allowlist (título, descrição, categoria, atributos públicos), redação de email/telefone/NIF/IBAN, `contentHash` SHA-256 com template/model/revisão | `src/server/modules/embeddings/text.ts` | — | Teste: PII nunca aparece no texto; hash muda com o conteúdo/template |
| **B4** | `EmbeddingProvider` + provider local e5-small (ONNX/Transformers.js, singleton, prefixos `query:`/`passage:`), provider `mock` para testes; timeout | `src/server/modules/embeddings/**` | — | Interface testada; modelo carregado uma vez; build não descarrega modelo |
| **B5** | Serviço de embeddings: enqueue transacional em create/update/archive de ofertas/necessidades, cancelar jobs obsoletos, upsert idempotente | `embeddings/service.ts`, `offers/service.ts`, `needs/service.ts` | B2/B3 | Escrever listagem não bloqueia no provider; hash igual não cria job |
| **B6** | Worker: claim `FOR UPDATE SKIP LOCKED`, retries com backoff, lease de jobs órfãos, `FAILED`/`CANCELLED`, sem Redis; CLI e/ou rota cron autenticada | `embeddings/worker.ts`, `scripts/embedding-worker.ts` | B5 | Jobs não duplicam; job antigo é cancelado; falha não perde dados |
| **B7** | Backfill idempotente com `--limit`, `--batch`, `--model`, `--max-usd`, progresso e relatório | `scripts/backfill-embeddings.ts` | B4/B5 | 500 listagens processadas; reexecução não duplica; custo $0 no local |
| **B8** | Pesquisa vetorial exata + híbrida RRF (`k=60`) com filtros dentro dos CTEs, flags `SEARCH_VECTOR_ENABLED`/`SEARCH_HYBRID_ENABLED`, fallback lexical | `search/vector.ts`, `search/hybrid.ts`, env | B2/B7, contrato A7 | Flag off devolve lexical; vetor nunca devolve `DRAFT`; p95 local ≤ 600 ms |
| **B9** | Golden set (40 consultas, classes, requisitos) + harness nDCG@10/recall@10/MRR/zero-result, por classe e bootstrap; `docs/17b-poc-results.md` | `docs/eval/**`, `scripts/eval-search.ts`, docs | B7 | Relatório com números reais ou estado “não executado” explícito; sem inventar |
| **B10** | Testes: PII, dimensão/finite, isolamento por organização, cascata, job stale, flag/rollback, pesquisa só `ACTIVE` | `*.test.ts`, `*.integration.test.ts` | B5/B6/B8 | Verdes com pgvector local |
| **B11** | Docs e operação: 17/17a estado, ADR 0001, `.env.example`, runbook de rollback/re-embedding | docs, `.env.example` | B1–B10 | Decisão go/no-go registada; rollback testado |

**Esforço E:** 8–12 dev-days. **Gate B:** PII zero, isolamento testado, fallback por flag, e híbrido ≥ lexical + 10% nDCG@10 **ou** decisão explícita de manter lexical. Sem golden set julgado, o resultado é “provisório”, não “aprovado”.

---

### Workstream C — Email de produção e autenticação (Sprint 3)

**Objetivo:** emails reais, localizados e resilientes; verificação de email aplicada em produção sem bloquear o desenvolvimento.

| ID | Tarefa | Ficheiros principais | Depende | Aceitação |
|---|---|---|---|---|
| **C1** | Adaptador de email atrás de `sendEmail`: provider `resend` via HTTP e `console` em dev; `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` validados em `env.ts` | `src/server/platform/email/**`, `src/env.ts` | — | Dev regista; produção envia; chave nunca no cliente/log |
| **C2** | Templates `pt`/`en` para verificação, recuperação e convite (texto + HTML simples), com assunto e CTA | `src/server/platform/email/templates/**` | C1 | Mesmo template nos dois locales; links corretos; sem strings soltas |
| **C3** | Ligar templates ao Better Auth; locale do `user.locale`/convite; link de convite deixa de estar fixo em `/pt`; guardar locale no registo | `src/server/auth/index.ts`, features de auth | C2 | Convite em `/en/...` para destinatário `en`; fallback `pt` |
| **C4** | `requireEmailVerification` configurável (produção liga, dev desliga) + UX de email não verificado e reenvio | `auth/index.ts`, `src/app/[locale]/(auth)/**`, messages | C1 | Registo em dev entra; em produção bloqueia até verificar; erro compreensível |
| **C5** | Falhas: timeout, retry limitado, log sem PII/tokens, não rebentar registo/recuperação | `email/**` | C1 | Provider em baixo não impede criar conta; log seguro |
| **C6** | Testes: locale, link, assunto, falha do provider, toggle de verificação, validação de env | `*.test.ts` | C1–C5 | Verdes sem chamar rede |
| **C7** | Docs: D32/D35 resolvidos, 05/10/16/18, `.env.example` | docs, `.env.example` | C1–C6 | Decisões registadas; nenhum doc diz “só log” |

**Esforço E:** 3–4 dev-days. **Gate C:** convite e recuperação chegam no idioma do destinatário; verificação ligada em produção; nenhum segredo/PII em logs.

---

### Workstream D — Administração, legal e suporte (Sprint 4)

**Objetivo:** operar o catálogo sem deploy, moderar com registo e cumprir transparência mínima.

| ID | Tarefa | Ficheiros principais | Depende | Aceitação |
|---|---|---|---|---|
| **D1** | Identidade de admin por allowlist `ADMIN_EMAILS`; `platformAdminProcedure` no tRPC; guard no layout `/admin`; nunca só na UI | `src/server/platform/admin.ts`, `trpc.ts`, `(app)/admin/layout.tsx` | — | Utilizador normal recebe 403; admin entra; sem email hardcoded |
| **D2** | `/admin`: visão geral (empresas, ofertas, necessidades, matches, recentes) | `(app)/admin/page.tsx`, serviço | D1 | Números reais; links para as secções |
| **D3** | `/admin/categories`: CRUD de categorias e `AttributeDefinition` (key, tipo, unidade, obrigatório, filtrável, regras), com validação Zod e auditoria mínima | `(app)/admin/categories/**`, `categories/service.ts`, router | D1 | Criar/editar sem deploy; key duplicada rejeitada; atributo inválido rejeitado |
| **D4** | Moderação: listar publicações, arquivar/ocultar com motivo obrigatório; registar ação (quem, quando, porquê) | `(app)/admin/moderation/**`, schema/migração, router | D1 | Arquivar remove do mercado; motivo guardado; ação idempotente |
| **D5** | `/legal/privacidade`, `/legal/termos` com conteúdo real (não placeholder), `/help` com contactos e FAQ curta; links no footer | `(public)/legal/**`, `(public)/help/**`, `site-footer.tsx`, messages | — | pt/en completos; links no footer; páginas indexáveis |
| **D6** | Rever exportação/eliminação de conta e retenção; documentar cookies/analytics (ou declarar ausência) | `docs/10`, `api/account/export`, messages | — | Fluxos documentados; sem analytics sem base legal |
| **D7** | Testes: 403 para não-admin, validação de categorias, moderação com motivo, páginas públicas | `*.test.ts`, `*.integration.test.ts`, e2e | D1–D4 | Verdes; nenhuma rota admin acessível sem allowlist |
| **D8** | Docs: D34 resolvido, 05/09/10/16/18 | docs | D1–D7 | Mapa de páginas atualizado |

**Esforço E:** 4–6 dev-days. **Gate D:** catálogo editável sem deploy, moderação auditável, legal publicado e ligado.

---

### Workstream E — Preparação para produção (Sprint 5)

**Objetivo:** deploy reproduzível, observável e recuperável; CI que prova o que o `pnpm verify` promete.

| ID | Tarefa | Ficheiros principais | Depende | Aceitação |
|---|---|---|---|---|
| **E1** | `Dockerfile` multi-stage, `output: "standalone"`, user não-root, healthcheck, `.dockerignore` | `Dockerfile`, `next.config.ts`, `.dockerignore` | — | `docker build` e `docker run` servem a app; imagem sem `.env`/node_modules de dev |
| **E2** | Release: `prisma migrate deploy` (nunca `db push`), script de deploy, runbook de rollback | `scripts/deploy.sh`, `docs/runbook.md` | E1 | Passos reproduzíveis; rollback documentado e testado |
| **E3** | CI: serviço PostgreSQL, `test:integration`, E2E crítico, `pnpm verify`, cache pnpm/Next, build da imagem | `.github/workflows/ci.yml` | — | Pipeline verde; falha em lint/tipo/teste/build bloqueia |
| **E4** | Logs estruturados JSON com `requestId`, sem PII/tokens; interface de error tracking (Sentry ou equivalente) por env | `src/server/platform/logger.ts`, `instrumentation.ts`, `next.config.ts` | — | Log de exemplo em JSON; contacto/token nunca aparece |
| **E5** | `/api/health` distingue liveness/readiness e verifica BD; sem detalhes internos em produção | `src/app/api/health/**` | — | 200 saudável; 503 sem BD; readiness não expõe stack |
| **E6** | Headers de segurança (CSP compatível com Next, HSTS em produção, `frame-ancestors`, `nosniff`, referrer/permissions policy) e revisão de dependências | `next.config.ts`, CI | — | Headers presentes; `pnpm audit` triado; sem `unsafe-eval` em produção |
| **E7** | Decidir rate limiting: manter memória (documentando limitação de instância única) ou tabela na BD; implementar a decisão | `rate-limit.ts`, docs/12 D25 | E1 | Decisão registada; limite funciona; rollback simples |
| **E8** | Backups automáticos + teste de restauro documentado; staging mínimo | `docs/runbook.md`, docs/12 D13/D33 | E1 | Backup/restore com dono e periodicidade; staging descrito |
| **E9** | Validação de env no arranque (produção falha cedo), segredos fora da imagem | `env.ts`, `instrumentation.ts`, `.env.example` | — | Arranque sem `DATABASE_URL`/`BETTER_AUTH_SECRET` falha com mensagem clara |
| **E10** | Testes: liveness/readiness, redação de logs, headers, Docker smoke | `*.test.ts`, CI | E1/E4/E5/E6 | Verdes no CI |

**Esforço E:** 5–7 dev-days. **Gate E:** deploy reproduzível, observável e recuperável; checklist de segurança assinada.

---

## 5. Gates de integração

### 5.1 Por workstream

Antes de entregar, cada agente corre, no seu worktree:

```bash
pnpm lint
pnpm typecheck
pnpm test
# quando o trabalho toca BD:
pnpm test:integration
# nunca em paralelo com os outros agentes (RAM):
# pnpm build
# pnpm test:e2e
```

E apresenta no relatório final: branch, commits, ficheiros tocados, testes corridos, decisões, riscos e o que ficou por fazer.

### 5.2 Integração global (agente principal)

1. **A** → correr lint/typecheck/unit/integration; revisão de segurança de contactos; build.
2. **B** (rebase sobre A) → ligar híbrido ao `search.listings`; correr avaliação; integration; build.
3. **C** → testes de email; build.
4. **D** → testes de autorização; build.
5. **E** → CI completo + Docker smoke + E2E; `pnpm verify`.
6. Actualizar 16, 17, 17a, 18, README e ADR; fechar checkboxes.

### 5.3 Matriz “tudo a funcionar” (após integração)

| O que | Como verificar | Esperado |
|---|---|---|
| Mercado público | `curl /pt/market` sem cookie | 200, listagens `ACTIVE` |
| Pesquisa lexical | `frigorifico`, `armazem frigorifico` | Resultados corretos, ranking estável |
| Pesquisa híbrida | flag on, golden set | ≥ lexical; fallback com flag off |
| Vector pipeline | backfill 500 listagens | 100% cobertura, sem PII |
| Contactos | payload público + tentativa sem acesso | 401/403, nunca contacto |
| Email | convite/recuperação em pt e en | Entrega real ou log localizado em dev |
| Admin | utilizador normal em `/admin` | 403 |
| Legal | `/pt/legal/privacidade`, `/en/legal/terms` | Conteúdo real, links no footer |
| Produção | `docker build` + `docker run` | App saudável, healthcheck verde |
| CI | PR | lint, tipos, unit, integration, E2E, build |
| Segurança | headers + logs | CSP/HSTS, sem PII |

### 5.4 Resultado do gate final (2026-11-22)

| Verificação | Resultado |
|---|---|
| `pnpm lint` | ✅ 230 ficheiros, 0 erros |
| `pnpm typecheck` | ✅ 0 erros (após `pnpm clean`) |
| `pnpm test` | ✅ 27 ficheiros, 146 testes |
| `pnpm test:integration` | ✅ 6 ficheiros, 35 testes |
| `pnpm verify` | ✅ lint + tipos + unitários + build |
| `pnpm test:e2e` | ✅ 20/20 testes (inclui redirecionamento pós-login e convite) |
| `docker build` (runner) | ✅ imagem construída; `--check` sem avisos |
| Smoke do contentor | ✅ `/api/health/ready` e `/api/health/live` 200; CSP/HSTS/nosniff/frame-ancestors presentes; `x-powered-by` ausente |
| Módulo de embeddings no standalone | ✅ `import('@huggingface/transformers')` resolve dentro da imagem |
| Pesquisa híbrida | ✅ smoke com provider mock; hidratação devolve o DTO público canónico |
| Relevância (nDCG/recall) | ⚠️ N/A — golden set sem julgamentos humanos; decisão do ADR 0001 continua `proposed` |
| Restauro real de backup / alertas | ⚠️ procedimento documentado; primeiro drill e configuração ficam para o go-live |

---

## 6. Riscos e mitigação

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| Cinco agentes a competir por RAM/CPU | Alta | Médio | Não correr builds/E2E em paralelo; validação pesada no gate de integração |
| Conflitos em `schema.prisma`, `messages`, `env.ts` | Alta | Médio | Dono por ficheiro + diffs mínimos + integração ordenada |
| `multilingual-e5-small` não descarrega/carrega em CPU fraca | Média | Alto | Provider `mock` para testes; modelo lazy; PoC pode terminar “não executado” com decisão explícita |
| Híbrido não bate o lexical | Média | Médio | Flag off; manter lexical; não forçar vector |
| Pesquisa pública muda o modelo de ameaça | Média | Alto | Projeção pública, testes de isolamento, contactos continuam protegidos |
| Email real sem domínio verificado | Média | Médio | Provider `console` em dev; documentar DNS/SPF/DKIM no runbook |
| Admin allowlist mal configurada | Baixa | Alto | Falha fechada (sem `ADMIN_EMAILS` = sem admins); 403 testado |
| CSP quebra Next/hydration | Média | Médio | CSP compatível com Next; testar build; report-only primeiro |
| Docker build pesado em 8 GB | Média | Médio | Build no CI; local só smoke |

---

## 7. Decisões que os workstreams podem fechar

| ID | Decisão | Proposta | Workstream |
|---|---|---|---|
| D30 | Acesso público às publicações | Público só de leitura | A |
| D32 | Fornecedor de email | Resend atrás de `sendEmail` | C |
| D34 | Admin da plataforma | Allowlist `ADMIN_EMAILS` | D |
| D35 | Verificação de email | Ligada em produção, desligada em dev | C |
| D25 | Rate limiting | Memória documentada (instância única) **ou** BD; decidir em E | E |
| D18 | pgvector | Fase 1 local, condicional à avaliação | B |
| D16 | Jobs | Outbox Postgres, sem Redis | B |
| D29/D33 | Imagem/runtime | Contentor Node standalone + Postgres gerido | E |

As escolhas são registadas em [12 — Decisões abertas](./12-decisoes-abertas.md) no merge que as implementa.

---

## 8. Relação com os outros documentos

- [16 — Plano de execução](./16-plano-de-execucao.md) — sprints e critérios originais.
- [17 — Pesquisa e vector search](./17-pesquisa-vector-search.md) — research, arquitetura e custos.
- [17a — PoC de vector search](./17a-vector-search-poc.md) — golden set, tarefas T0–T10 e critérios go/no-go.
- [12 — Decisões abertas](./12-decisoes-abertas.md) — D16, D18, D25, D30, D32, D34, D35.
- [05 — Funcionalidades](./05-funcionalidades.md) · [07 — API](./07-api.md) · [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md).
