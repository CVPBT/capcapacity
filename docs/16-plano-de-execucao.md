# 16 — Plano de execução: do estado atual ao MVP estável

> **Documento operacional.** Traduz a revisão de estado (2026-11-09) num plano de trabalho ordenado, com tarefas, dependências e critérios de aceitação. Complementa o [planeamento por fases](./11-planeamento.md); não o substitui.
>
> **Objetivo:** chegar a um repositório em que `lint`, `typecheck`, testes e `build` passam de forma reproduzível, o MVP está funcionalmente fechado e existe um caminho claro para produção.
>
> **Regra:** cada sprint termina com o repositório verde e um PR revisto. Nenhum sprint começa com o anterior a meio.
>
> **Estado em 2026-11-22:** Sprints **0–5 fechados** e integrados. Os Sprints 2–5 e a iniciativa de pesquisa (Fases 0–1 do [documento 17](./17-pesquisa-vector-search.md)) foram executados em cinco workstreams paralelos e integrados em `chore/stabilize` (branch de integração `integration/parallel-2026-11-22`); o quadro canónico e os resultados do gate estão no [documento 18](./18-execucao-paralela.md). A pesquisa lexical está implementada; a Fase 1 local está tecnicamente validada, mas a relevância aguarda julgamentos no golden set.

---

## 1. Estado de partida (verificado em 2026-11-09, antes do Sprint 0)

| Verificação | Resultado | Nota |
|---|---|---|
| `pnpm typecheck` | ✅ passa | Só depois de limpar `.next`; os tipos gerados referenciavam páginas apagadas |
| `pnpm lint` | ❌ 6 erros | Formatação (Biome) em ficheiros da branch de mockups |
| `pnpm build` | ❌ falha no Turbopack | Bug de `next/font/google` no Next 16.4.2; `next build --webpack` passa |
| `pnpm test` | ⚠️ 24/26 | Os 2 testes de integração falham sem PostgreSQL a correr |
| `pnpm test:e2e` | ⚠️ não executado | Só 5 specs, todos de auth/estrutura |
| Working tree | ❌ 34 ficheiros, +2 930/−741 linhas | Branch `feat/mockups-mvp` por fechar/commitar |
| Docker | ❌ parado | `docker compose ps` sem contentores |

**Conclusão:** o produto está mais avançado do que a documentação indica. O Sprint 0 fechou esta baseline: `lint`, `typecheck`, unitários, integração, build e E2E estão verdes (ver §5).

---

## 2. Princípios de execução

1. **Um sprint = uma branch = um ou mais PRs pequenos.** Evitar PRs com milhares de linhas.
2. **Segurança antes de UI.** Nenhum contacto ou dado protegido é exposto antes de existir autorização no servidor.
3. **Nada de dados fictícios em caminhos reais.** Mockups vivem atrás de uma flag de demonstração ou saem antes do MVP.
4. **Toda a funcionalidade entra com teste.** Unitário para regras; integração para BD/autorização; E2E para o fluxo crítico.
5. **i18n desde o início.** Nenhuma string visível hardcoded; `pt` e `en` sempre atualizados.
6. **Documentação acompanha o código.** O PR que muda comportamento atualiza o doc correspondente.
7. **Sem infraestrutura especulativa.** Redis, filas, microserviços e IA continuam fora até haver necessidade demonstrada.

---

## 3. Decisões que precisam de resposta

Estas decisões não bloqueiam o Sprint 0, mas bloqueiam os sprints indicados. Cada uma tem uma **proposta por omissão** para não parar o trabalho.

| ID | Decisão | Proposta por omissão | Bloqueia |
|---|---|---|---|
| D30 | Ofertas/necessidades/empresas são públicas ou exigem login? | **Público só de leitura** (mercado, detalhe, empresa); contactos e correspondências (`/matches`) exigem sessão | Sprint 2 |
| D31 | Modelo de contacto e limites do plano gratuito | **3 ofertas + 3 necessidades não arquivadas; 5 desbloqueios de contacto/mês por empresa** | Sprint 1 |
| D32 | Fornecedor de email transacional | **Resend** (fallback: Postmark/SES); em dev continua o log | Sprint 3 |
| D33 | Alojamento e runtime de produção | **Contentor Node + PostgreSQL gerido** (Fly/Railway/Render); decidir até ao Sprint 5 | Sprint 5 |
| D34 | Identidade de administrador da plataforma | **Allowlist `ADMIN_EMAILS`** no MVP; tabela de roles depois | Sprint 4 |
| D35 | Enforcement de verificação de email | **Ligado em produção**, desligado em dev via env | Sprint 3 |

> Registar as escolhas em [12 — Decisões abertas](./12-decisoes-abertas.md) no PR que as implementa.

---

## 4. Visão geral dos sprints

| Sprint | Nome | Resultado | Estimativa | Depende de | Estado |
|---|---|---|---|---|---|
| **0** | Estabilizar | Repo limpo, checks verdes, docs sincronizados | 1–2 dias | — | ✅ |
| **1** | Contactos protegidos + limites | Nenhum contacto exposto sem autorização; plano gratuito aplicado | 3–5 dias | Sprint 0, D31 | ✅ |
| **2** | Descoberta pública | Mercado e detalhe acessíveis sem login; SEO básico | 2–3 dias | Sprint 1, D30 | ✅ WS A |
| **3** | Email e auth de produção | Email real, localizado; verificação aplicada | 2–3 dias | Sprint 0, D32/D35 | ✅ WS C |
| **4** | Admin, legal e suporte | Catálogo editável; páginas legais; moderação mínima | 2–4 dias | Sprint 1, D34 | ✅ WS D |
| **5** | Preparação para produção | Deploy reproduzível, observabilidade, CI completo | 4–6 dias | Sprints 1–4, D33 | ✅ WS E |
| **P0** | Pesquisa lexical (Fase 0) | Pesquisa no servidor com acentos/gralhas/sinónimos | 5–8 dias | Sprint 2 | ✅ WS A |
| **P1** | Pesquisa vetorial local (Fase 1) | pgvector + e5-small + híbrido + avaliação | 8–12 dias | P0 | ✅ WS B (relevância N/A) |

**Ordem de integração (2026-11-22):** 0 → 1 → (A = Sprint 2 + P0) → (B = P1) → C → D → E. Detalhe, donos de ficheiros e gates em [18 — Execução paralela](./18-execucao-paralela.md).

---

## 5. Sprint 0 — Estabilizar (1–2 dias)

**Objetivo:** qualquer pessoa consegue clonar, arrancar e ver tudo verde; a branch de mockups fica integrada.

### S0.1 — Arrancar a base de dados e validar o ambiente

- [x] `docker compose up -d db` e esperar pelo healthcheck.
- [x] `pnpm db:generate && pnpm db:deploy && pnpm db:seed`.
- [x] Confirmar `/api/health` com 200 e ligação à BD.
- [x] Correr `pnpm test` (24 unitários) e `pnpm test:integration` (2) e confirmar tudo verde.

**Aceitação:** ambiente local reproduzível a partir de `.env.example`; testes de integração passam.

### S0.2 — Desbloquear o build

- [x] Confirmar o bug: `pnpm build` falha em `next/font/google`; `pnpm exec next build --webpack` passa.
- [x] Trocar `build` para `next build --webpack` e adicionar `build:turbo` para testar quando o Next corrigir.
- [x] Documentar o workaround no README e neste plano.
- [x] Confirmar que `pnpm dev` compila a fonte sem erro.

**Aceitação:** `pnpm build` termina com exit 0 numa máquina limpa.

### S0.3 — Lint e formatação

- [x] `pnpm check` para aplicar as correções do Biome.
- [x] Rever o diff (não aceitar alterações de comportamento).
- [x] `pnpm lint` com 0 erros.

**Aceitação:** `pnpm lint` verde.

### S0.4 — Scripts de qualidade

- [x] Adicionar `"clean": "rm -rf .next"`.
- [x] Adicionar `"verify": "pnpm lint && pnpm typecheck && pnpm test && pnpm build"`.
- [x] Documentar no README que, após mover/apagar páginas, se deve correr `pnpm clean` antes do typecheck.

**Aceitação:** `pnpm verify` é o comando único de verificação local.

### S0.5 — Integrar a branch de mockups

- [x] Commitar o trabalho existente na branch `feat/mockups-mvp` (rotas e redirects, mercado e detalhe, dashboard e perfil, seed de mockups, fluxo de sign-up).
- [ ] Abrir PR(s) e garantir CI verde (pendente: push).
- [x] Verificar que nenhum segredo, `.env`, `.next` ou script local entrou no commit.

**Aceitação:** working tree limpa; branches prontas para PR (`main` ainda não atualizado).

### S0.6 — Remover ou isolar dados fictícios

Ficheiro: `src/features/listings/format.ts`.

- [x] `isVerifiedListing()`: remover o selo "verificado" (não existe modelo de verificação) ou esconder atrás de demo.
- [x] `distanceFor()`: remover distância inventada até existir geolocalização real (D17/PostGIS é pós-MVP).
- [x] `matchPercent()`: usar o score real do matching quando existir; caso contrário, não mostrar percentagem.
- [x] `verified` no perfil da empresa: deixar de o apresentar como facto.
- [x] Se for preciso manter o aspeto dos mockups, criar `NEXT_PUBLIC_DEMO_MODE` e um aviso visível "Demonstração".

**Aceitação:** nenhuma métrica inventada é apresentada como real fora do modo demo.

### S0.7 — Separar testes unitários de integração

- [x] `pnpm test` corre apenas testes unitários (sem BD).
- [x] Adicionar `pnpm test:integration` para `*.integration.test.ts`, exigindo `DATABASE_URL` e falhando com mensagem clara se a BD não estiver acessível.
- [x] CI corre unitários, integração, E2E e build da imagem (Sprint 5 — ver §10).

**Aceitação:** `pnpm test` verde sem BD; `pnpm test:integration` verde com BD.

### S0.8 — Sincronizar documentação

- [x] `README.md` e `docs/README.md`: estado real (Fase 5 concluída, Fase 6 em curso).
- [x] `docs/11-planeamento.md`: marcar Fase 4 e 5 conforme o código; registar o que falta na Fase 6.
- [x] `docs/09-frontend.md`: mapa de páginas real (`/market`, `/company/profile`, tabs) e decisão de acesso.
- [x] Indexar `docs/15-mockups-mvp.md` e este documento.
- [x] Registar D30–D35 em `docs/12-decisoes-abertas.md`.

**Aceitação:** nenhum doc diz "Fase 1" ou lista rotas que já não existem.

### Critérios de saída do Sprint 0

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` verdes.
- [x] Working tree limpa e branches prontas para PR (`main` ainda não atualizado).
- [x] Ambiente documentado e reproduzível.
- [x] Docs alinhados com o código.

---

## 6. Sprint 1 — Contactos protegidos + limites (P0) ✅

**Objetivo:** cumprir F-BILL-01/F-BILL-02 e docs/10 §9. Antes deste sprint, os contactos eram devolvidos diretamente ao cliente — o maior risco de produto/segurança.

### S1.1 — Fixar o modelo de acesso

- [x] Confirmar D31: quota gratuita, período (mensal), o que conta (desbloqueios, não visualizações).
- [x] Definir o que é "contacto": nome, email e telefone. O website do perfil mantém-se público.
- [x] Documentar em `docs/08-matching.md` (§10) e `docs/10-seguranca.md` (§9).

### S1.2 — Persistir correspondências e acessos

- [x] Decidir quando persistir: **no desbloqueio** (`match.unlockContact` faz upsert do par), mantendo `match.list` sem efeitos laterais.
- [x] Adicionar migração Prisma para o índice de quota (`organizationId`, `accessType`, `grantedAt`).
- [x] Garantir que `MatchAccess` tem `expiresAt` e um índice por organização/data.

### S1.3 — Serviço e procedures

- [x] `match.unlockContact({ offerId, needId })`: verifica sessão, empresa ativa, papel, quota, grava `MatchAccess(CONTACT)` e devolve os contactos.
- [x] `match.contact({ offerId, needId })`: devolve contactos **apenas** se existir acesso válido; `match.contactQuota` expõe a quota.
- [x] Remover contactos dos payloads públicos: `offer.listPublic`, `offer.byId`, `need.listPublic`, `need.byId`, `company.bySlug`.
- [x] Aplicar rate limiting à mutação e registar o acesso em `MatchAccess` (organização, par, data).
- [x] Mensagens de erro distintas para: sem sessão, sem permissão, sem quota, acesso em falta/expirado.

### S1.4 — UI

- [x] Detalhe de oferta/necessidade: contactos escondidos; CTA para as correspondências.
- [x] Página da empresa: contactos escondidos; CTA para as correspondências; website público.
- [x] Cartão de match: desbloqueio, estado "já desbloqueado" e quota restante.
- [x] Estados de loading/erro/limite atingido; strings em `pt` e `en`.
- [x] Acessibilidade: botão com nome acessível, foco e anúncio do resultado.

### S1.5 — Limites do plano gratuito

- [x] Módulo de configuração (`src/server/modules/billing/limits.ts`) com limites e período.
- [x] Aplicar na criação de ofertas/necessidades e no desbloqueio.
- [x] UI mostra a quota de desbloqueios; a criação bloqueada devolve mensagem clara.
- [x] Testes de fronteira (limite, limite+1, arquivar para libertar quota).

### S1.6 — Testes

- [x] Unitários: leitura/normalização de contactos.
- [x] Integração: empresa A não acede a contactos alheios; acesso persiste; acesso expirado é recusado; quota mensal.
- [x] E2E: desbloquear contacto, consultar contacto e recusar empresas sem relação com o par.
- [x] Teste de regressão: payloads públicos não contêm email/telefone nem `metadata`.

**Critérios de saída:** ✅ nenhum contacto sai do servidor sem `MatchAccess`; ✅ testes de isolamento e quota passam; ✅ documentação atualizada.

---

## 7. Sprint 2 — Descoberta pública (2–3 dias)

> **Execução:** Workstream A em [18 §4](./18-execucao-paralela.md#workstream-a--descoberta-pública--pesquisa-lexical-sprint-2--fase-0), incluindo a Fase 0 da pesquisa.

**Objetivo:** decidir e implementar D30. Se o produto é uma plataforma de descoberta, as publicações têm de ser indexáveis e visíveis sem login.

- [x] Mover mercado, detalhe de oferta/necessidade e perfil de empresa para `(public)`.
- [x] Separar o shell autenticado do público: header público com Mercado/Ofertas/Necessidades + Entrar/Registar; `requireSession` fica fora do layout público.
- [x] Mercado: ofertas/necessidades públicas; correspondências em `/matches` autenticada; CTAs de publicar pedem sessão.
- [x] Contactos continuam protegidos (Sprint 1); desbloquear pede login. Procedures públicas só devolvem `ACTIVE` e campos públicos.
- [x] `generateMetadata` por publicação/empresa; canonical e alternates pt/en; Open Graph básico.
- [x] `sitemap.ts` e `robots.ts` coerentes; canonical por locale; área `(app)` `noindex`.
- [x] Paginação/“carregar mais” no mercado; categoria e ordenação no servidor; `q`/`category`/`sort` no URL.
- [x] Pesquisa lexical Fase 0 no servidor (`search.listings`): FTS pt-PT + `unaccent` + `pg_trgm` + sinónimos + ranking.
- [x] E2E escrito: `e2e/public-discovery.spec.ts` (visitante vê mercado/detalhe; CTA de contacto leva a sign-in; `DRAFT` não aparece).
- [x] Atualizar docs/05, docs/07, docs/09, docs/10 e docs/12 com a decisão.

**Critérios de saída:** visitante navega e indexa publicações; nenhuma fuga de contactos. **Estado:** implementado no Workstream A; build/E2E correm no gate de integração.

---

## 8. Sprint 3 — Email e autenticação de produção (2–3 dias)

> **Execução:** Workstream C em [18 §4](./18-execucao-paralela.md#workstream-c--email-de-produção-e-autenticação-sprint-3).

**Objetivo:** fechar F-NOTIF-01/F-I18N-02 e preparar verificação de email.

- [x] Implementar adaptador de email real (D32) atrás de `sendEmail`; manter o log em dev.
- [x] Templates `pt`/`en` para: verificação, recuperação, convite.
- [x] Usar `user.locale` / locale do convite; link de convite deixa de estar fixo em `/pt`.
- [x] Validar `EMAIL_FROM`, `EMAIL_PROVIDER`, `EMAIL_API_KEY` em `src/env.ts`.
- [x] Tratamento de falhas: log, retry limitado, não bloquear o registo.
- [x] Ligar `requireEmailVerification` em produção (D35) e tratar UX de email não verificado.
- [x] Testes: template no locale certo, link correto, falha do fornecedor não rebenta o fluxo.

**Critérios de saída:** um convite e uma recuperação chegam por email, no idioma do destinatário; verificação aplicada em produção.

**Implementado:** `src/server/platform/email/` (providers `console`/`resend` via HTTP), templates localizados, validação em `src/env.ts` e UX de reenvio no login/registo/conta. O envio real fica dependente de `EMAIL_API_KEY` e de um domínio verificado no fornecedor.

---

## 9. Sprint 4 — Administração, legal e suporte (2–4 dias)

> **Execução:** Workstream D em [18 §4](./18-execucao-paralela.md#workstream-d--administração-legal-e-suporte-sprint-4).

**Objetivo:** permitir operar o catálogo e cumprir requisitos mínimos de transparência.

### Administração

- [x] Guard de admin (D34) no layout de `/admin` e nas procedures (nunca só na UI). `ADMIN_EMAILS` com falha fechada; 404 na UI e `FORBIDDEN` no tRPC.
- [x] `/admin`: visão geral real (empresas, ofertas, necessidades, correspondências, desbloqueios e atividade recente).
- [x] `/admin/categories`: CRUD de categorias e definições de atributos (F-CAT-03), com Zod, normalização e erros claros.
- [x] Moderação mínima (F-ADMIN-02): arquivar publicações com motivo obrigatório; auditoria `ModerationAction` idempotente.
- [x] Testes de autorização: utilizador normal recebe `FORBIDDEN`; página admin devolve 404.

### Legal e suporte

- [x] `/legal/privacidade` e `/legal/termos` (conteúdo real, não placeholder).
- [x] `/help` com contactos e FAQ curta.
- [x] Links no footer; páginas em `pt` e `en`.
- [x] Rever exportação/eliminação de conta e prazos de retenção (docs/10 §13).
- [x] Sem analytics/cookies não essenciais: não é necessário banner; requisitos de uma futura introdução documentados.

**Critérios de saída:** catálogo editável sem deploy; páginas legais publicadas e ligadas. ✅

---

## 10. Sprint 5 — Preparação para produção (4–6 dias)

> **Execução:** Workstream E em [18 §4](./18-execucao-paralela.md#workstream-e--preparação-para-produção-sprint-5).

**Objetivo:** Fase 7 do planeamento.

### Build e deploy

- [x] `Dockerfile` multi-stage com `output: "standalone"`, utilizador não-root e healthcheck.
- [x] `prisma migrate deploy` como passo de release (nunca `db push`), com imagem `migrator` separada.
- [x] Script de deploy e runbook de rollback (`scripts/deploy.sh`, [runbook](./runbook.md)).
- [x] Segredos fora da imagem; validação de env no arranque (`src/instrumentation.ts` → `requireServerEnv()`).

### CI/CD

- [x] Serviço PostgreSQL no CI para testes de integração (`pgvector/pgvector:pg18`).
- [x] E2E no CI (auth, publicar, desbloquear contacto, health e headers).
- [x] `pnpm verify` como gate de qualidade; cache de pnpm/Next (o job `quality` corre lint/tipos/unit/build em sequência).
- [x] Build da imagem no CI (stages `runner` e `migrator`, com cache BuildKit) e smoke com migrações + readiness.

### Observabilidade e operação

- [x] Logs estruturados (JSON) com request id; nunca logar contactos/tokens.
- [x] Error tracking (Sentry ou equivalente) por env, sem SDK obrigatório.
- [x] `/api/health` distingue liveness/readiness e verifica BD.
- [x] Backups automáticos + teste de restauro documentado (runbook §7; primeiro drill pendente).
- [x] Rate limiting: mantido em memória com limitação de instância única documentada (D25).
- [x] HTTPS, headers de segurança (CSP, HSTS, frame-ancestors) e revisão de dependências (audit triado no runbook).

**Critérios de saída:** deploy reproduzível, observável e recuperável; checklist de segurança assinada. Verificação final no gate de integração (Docker smoke, E2E e restauro real).

### 10.1 Pesquisa (Fases 0–1) — em paralelo com os Sprints 2–5

A pesquisa deixou de ser “Futuro”: o [documento 17](./17-pesquisa-vector-search.md) fixou a decisão (lexical primeiro, pgvector condicional) e o [17a](./17a-vector-search-poc.md) o plano de PoC. A execução está dividida:

- **Fase 0 (lexical)** no Workstream A: FTS pt-PT, `unaccent`, `pg_trgm`, sinónimos, ranking, `search.listings`. **Estado:** implementada (migração `search_lexical`, módulo `src/server/modules/search`, router público, UI com debounce/paginação); falta a medição nDCG no golden set do Workstream B.
- **Fase 1 (vector local)** no Workstream B: `multilingual-e5-small`, pgvector exato, jobs em Postgres, RRF, golden set e avaliação.
- **Casos B/C e Fase 2** continuam no backlog, dependentes de evidência (ver [17 §14.3](./17-pesquisa-vector-search.md#143-caso-b--recall-semântico-no-matching) e [§15](./17-pesquisa-vector-search.md#15-rollout-faseado)).

---

## 11. Backlog pós-MVP (não iniciar antes do Sprint 5)

| Item | Nota |
|---|---|
| Subscrições e pagamentos (F-BILL-03/04) | Depende de D11/D12 |
| Comparação e ajuste de pesos de matching (F-MATCH-06/07) | Depois de haver volume |
| Pesquisa avançada e guardada (F-DISC-03) | Cliente |
| 2FA/SSO e sessões ativas (F-AUTH-05/06) | Segurança |
| Múltiplas empresas por utilizador (F-TEAM-05) | Requer mudança de modelo |
| Editor de traduções do catálogo (F-I18N-03) | i18n |
| Notificações de novas correspondências (F-NOTIF-02) | Email/push |
| IA, pgvector, PostGIS, chat | Só com necessidade demonstrada |

---

## 12. Rotina de trabalho

### Branches

```
main
├── chore/stabilize              (Sprint 0)
├── feat/contact-access          (Sprint 1)
├── feat/public-discovery        (Sprint 2)
├── feat/email-production        (Sprint 3)
├── feat/admin-legal             (Sprint 4)
└── chore/production-readiness   (Sprint 5)
```

### Commits

Convenção já usada no repositório: `feat(scope):`, `fix(scope):`, `chore:`, `docs:`, `test:`.
Commits pequenos e com uma intenção; nunca misturar refactor com feature.

### PR

- Descrição com: objetivo, decisão tomada, como testar, riscos.
- Máximo recomendado: ~400 linhas de diff (excluindo gerados).
- CI obrigatório: lint, typecheck, unitários, build.
- Pelo menos uma revisão; auto-revisão guiada pelo checklist de [04 §14](./04-principios-implementacao.md#14-checklist-de-revisão-definition-of-done).
- Screenshots antes/depois em mudanças visuais.

### Definição de pronto (por tarefa)

- [ ] Critérios de aceitação satisfeitos.
- [ ] Testes adicionados/atualizados e verdes.
- [ ] `pt` e `en` atualizados; sem strings hardcoded.
- [ ] Acessibilidade verificada (teclado, foco, labels, contraste).
- [ ] Autorização no servidor, não só na UI.
- [ ] Documentação e decisões atualizadas.
- [ ] Sem segredos, dados reais ou artefactos de build no diff.

---

## 13. Primeiro dia — passo a passo

```bash
# 1. Estado limpo e branch de estabilização
git status
git switch -c chore/stabilize

# 2. Base de dados
docker compose up -d db
pnpm install
pnpm db:generate
pnpm db:deploy
pnpm db:seed

# 3. Baseline
curl -s localhost:3000/api/health   # precisa de `pnpm dev` noutra terminal
pnpm test
pnpm test:integration
pnpm lint

# 4. Corrigir formatação e build
pnpm check
pnpm build
pnpm clean
pnpm typecheck
pnpm test:e2e

# 5. Fechar Sprint 0
git add -A
git commit -m "chore: estabilizar checks e integrar mockups do MVP"
```

> **Atenção:** `pnpm db:seed:mockups` limpa dados de domínio (organizações, ofertas, necessidades, matches). Só correr em base de dados local/demo, nunca em partilhada.

---

## 14. Matriz "tudo a funcionar"

| O que | Como verificar | Esperado |
|---|---|---|
| BD local | `docker compose ps` | `db` healthy |
| App | `pnpm dev` + `curl /api/health` | 200, `status: ok` |
| Lint | `pnpm lint` | 0 erros |
| Tipos | `pnpm clean && pnpm typecheck` | 0 erros |
| Unitários | `pnpm test` | todos verdes, sem BD |
| Integração | `pnpm test:integration` | verdes com BD |
| Build | `pnpm build` | exit 0 |
| E2E | `pnpm test:e2e` | specs verdes |
| Fluxo demo | login `demo@capcapacity.pt` / `demo12345` | mercado, matches e dashboard com dados |
| Segurança | tentar ler contacto sem acesso | 401/403, nunca contacto no payload |

---

## 15. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Bug de `next/font` no Turbopack (Next 16.4.2) | Build com `--webpack` + issue interna; testar patch antes de atualizar |
| Versões canary/experimentais de Next/Prisma | Fixar versões; atualizar num PR isolado com build/E2E verdes |
| Seed de mockups destrutivo | Guard por `NODE_ENV`/`DEMO_MODE` e confirmação explícita |
| Contactos guardados em `organization.metadata` (JSON) | Filtrar sempre no servidor; considerar tabela própria se crescer |
| Uma empresa por utilizador | Decisão de produto assumida; documentar e testar |
| Scope creep (pagamentos, IA, chat) | Backlog pós-MVP; só entra com necessidade demonstrada |
| Falta de staging | Criar ambiente de staging no Sprint 5 antes do go-live |

---

## 16. Documentos relacionados

- [11 — Planeamento](./11-planeamento.md) · [12 — Decisões abertas](./12-decisoes-abertas.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [08 — Matching](./08-matching.md)
- [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md)
- [15 — Mockups do MVP](./15-mockups-mvp.md)
