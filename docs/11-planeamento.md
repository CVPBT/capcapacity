# 11 — Planeamento

> Ordem de execução, marcos, critérios de saída e o primeiro objetivo concreto.

---

## 1. Abordagem

Desenvolvimento **incremental por fases**, cada uma com um resultado verificável. Nenhuma fase avança sem a anterior estar estável. A documentação ([`docs/`](./README.md)) precede a implementação de cada fase.

**Princípios de execução:**

- Entregar **fluxos verticais** (do ecrã à base de dados) em vez de camadas isoladas.
- Segurança e testes entram **com** a funcionalidade, não depois.
- Evitar infraestrutura antes de necessidade demonstrada.

---

## 2. Visão geral das fases

| Fase | Nome | Resultado |
|---|---|---|
| **0** | Documentação | Desenho consolidado (esta pasta) |
| **1** | Estrutura do projeto | Aplicação Next.js mínima que arranca |
| **2** | Base de dados | PostgreSQL + Prisma + migrações + seed |
| **3** | Autenticação e organizações | Better Auth, sessões, papéis, isolamento |
| **4** | Ofertas e necessidades | Publicação com atributos configuráveis |
| **5** | Matching | Correspondências com pontuação e explicação |
| **6** | Monetização | Limites, desbloqueio de contactos, pagamentos |
| **7** | Preparação para produção | Testes, observabilidade, segurança operacional |

---

## 3. Fases em detalhe

### Fase 0 — Documentação ✅

- [x] Visão geral, âmbito, glossário.
- [x] Stack.
- [x] Arquitetura e fronteiras.
- [x] Princípios de implementação.
- [x] Funcionalidades.
- [x] Modelo de dados, API, matching, frontend e segurança.
- [x] Planeamento e decisões abertas.
- [x] Revisão de consistência.

**Saída:** desenho coerente e sem contradições conhecidas.

### Fase 1 — Estrutura do projeto ✅

- [x] Criar repositório Git e `.gitignore`.
- [x] Inicializar Next.js (App Router) + TypeScript.
- [x] Configurar Tailwind CSS e shadcn/ui.
- [x] Configurar **i18n** com `next-intl` (`pt`/`en`, rotas `/[locale]`, `messages/`).
- [x] Configurar **Biome** (lint + formatação) e `tsc --noEmit`.
- [x] Configurar **Docker** + Docker Compose (apenas o serviço `db`, PostgreSQL 18).
- [x] Criar rota `/api/health` (app; verificação da base de dados na Fase 2).
- [x] Configurar Vitest e Playwright (browsers do Playwright a instalar com `pnpm exec playwright install`).
- [x] Estabelecer CI mínima (tipos, lint, testes, build).

**Critérios de saída:** ✅ `docker compose up -d` arranca o PostgreSQL; `pnpm dev` serve a app; `/api/health` responde; `/pt` e `/en` renderizam; build de produção funciona.

### Fase 2 — Base de dados

- [x] Configurar PostgreSQL no ambiente (local Docker / PostgreSQL direto / Supabase).
- [x] Configurar o adaptador Prisma 7 (`@prisma/adapter-pg`) e o cliente gerado (`src/generated/prisma`).
- [x] Adicionar scripts `db:generate`, `db:migrate`, `db:deploy`, `db:push`, `db:seed`, `db:studio`.
- [x] Health check com verificação da ligação à base de dados.
- [x] Criar `prisma/schema.prisma` com as tabelas do Better Auth e o modelo de domínio inicial.
- [x] Criar as primeiras migrações (`prisma migrate dev`).
- [x] Escrever `prisma/seed.ts` com categorias e atributos de exemplo.
- [x] Escrever testes de integração contra PostgreSQL real (ignorados quando não há `DATABASE_URL`).

**Critérios de saída:** ✅ migrações aplicam num banco limpo; seed corre; testes de integração passam.

### Fase 3 — Autenticação e organizações

- [x] Configurar Better Auth com adaptador Prisma.
- [x] Implementar registo, login e logout ([F-AUTH-01](./05-funcionalidades.md#f-auth-01--registo-de-utilizador--mvp), [F-AUTH-02](./05-funcionalidades.md#f-auth-02--login--logout--mvp)).
- [x] Configurar verificação de email e recuperação de palavra-passe (envio; enforcement desligado em dev) ([F-AUTH-03](./05-funcionalidades.md#f-auth-03--verificação-de-email--mvp), [F-AUTH-04](./05-funcionalidades.md#f-auth-04--recuperação-de-palavra-passe--mvp)).
- [x] Localizar emails no locale do destinatário ([F-I18N-02](./05-funcionalidades.md#f-i18n-02--emails-localizados--mvp)).
- [x] Configurar o plugin de organizações (criação de empresa + perfil via hook) ([F-TEAM-01](./05-funcionalidades.md#f-team-01--criar-empresa--mvp)).
- [x] *Access control* custom com o papel `viewer` (`src/lib/auth/access.ts`, partilhado servidor/cliente).
- [x] Implementar convites e gestão de membros ([F-TEAM-03](./05-funcionalidades.md#f-team-03--convidar-e-gerir-membros--mvp)): página `equipa` (listar, convidar, alterar papel, remover) e `aceitar-convite/[id]`.
- [x] Implementar `organizationProcedure` + helpers de papel (tRPC montado).
- [x] Testes de isolamento entre organizações ([10 §8](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas)).
- [x] Restringir a **uma empresa por utilizador** (criação e aceitação de convites).
- [x] Rate limiting e verificação de `Origin` (aplicados pelo Better Auth nas rotas de autenticação).

**Critérios de saída:** ✅ o fluxo do [marco M1](#4-primeiro-objetivo-concreto-marco-m1) funciona end-to-end; ✅ testes de autorização passam.

### Fase 4 — Ofertas e necessidades

- [x] Criar categorias e definições de atributos (`category.list` / `category.attributes`; seed já existente) ([F-CAT-01/02](./05-funcionalidades.md#5-cat--categorias-e-atributos)).
- [x] Implementar ofertas ([F-OFF-01/02/03](./05-funcionalidades.md#6-off--ofertas)): `offer.create/update/archive/listMine/listPublic/byId` + páginas de criar/listar.
- [x] Implementar necessidades ([F-NEED-01/02](./05-funcionalidades.md#7-need--necessidades)): `need.*` (mesma forma) + páginas.
- [x] Guardar atributos flexíveis em `JSONB` com validação contra as definições (forma por Zod; regras por tipo no serviço).
- [x] Formulários dinâmicos por categoria (Client Components).
- [x] Pesquisa e filtros básicos ([F-DISC-01/02](./05-funcionalidades.md#8-disc--descoberta-e-pesquisa)): UI de mercado em `/market` (tabs de ofertas/necessidades) com pesquisa, categoria, localização, atributos e ordenação.
- [x] Detalhe de oferta/necessidade em `/offers/[id]` e `/needs/[id]`, com edição/arquivo a partir da área da empresa.

**Pós-MVP:** tradução do catálogo (categorias/atributos) ([F-I18N-03](./05-funcionalidades.md#f-i18n-03--catálogo-traduzido--pós-mvp)).

> O acesso público às listagens e detalhes está a ser decidido no [plano de execução](./16-plano-de-execucao.md) (D30, Sprint 2). Os filtros por distância e o selo "verificado" só aparecem com `NEXT_PUBLIC_DEMO_MODE=true` (dados ilustrativos).

**Critérios de saída:** ✅ publicar oferta e necessidade com atributos corretos; ✅ listagem, filtros e detalhe implementados.

### Fase 5 — Matching ✅

- [x] Definir critérios obrigatórios por categoria ([08 §3](./08-matching.md#3-etapa-1--filtros-obrigatórios)).
- [x] Implementar seleção de candidatos ([F-MATCH-01](./05-funcionalidades.md#f-match-01--seleção-de-candidatos--mvp)).
- [x] Implementar cálculo da pontuação ([F-MATCH-02](./05-funcionalidades.md#f-match-02--pontuação-de-compatibilidade--mvp)).
- [x] Separar compatibilidade, cobertura e confiança ([F-MATCH-03](./05-funcionalidades.md#f-match-03--cobertura-e-confiança-separadas--mvp)).
- [x] Gerar explicações ([F-MATCH-04](./05-funcionalidades.md#f-match-04--explicação-do-resultado--mvp)).
- [x] Tratar dados incompletos ([F-MATCH-05](./05-funcionalidades.md#f-match-05--tratamento-de-dados-incompletos--mvp)).
- [x] Interface de resultados em `/market` (tab "Para ti").
- [x] Testes de casos-limite ([08 §11](./08-matching.md#11-testes-e-casos-limite)).

**Critérios de saída:** ✅ resultados determinísticos, explicados, com comportamento correto em dados incompletos.

> A persistência de `Match`/`MatchAccess` e o acesso a contactos por correspondência entram na Fase 6 (Sprint 1 do [plano de execução](./16-plano-de-execucao.md)).

### Fase 6 — Monetização ✅

> **MVP concluído.** Limites do plano gratuito e desbloqueio de contactos implementados (Sprint 1 do [plano de execução](./16-plano-de-execucao.md)). Subscrições e pagamentos continuam pós-MVP.

**MVP — limites e desbloqueio:**
- [x] Definir limites globais da versão gratuita ([F-BILL-01](./05-funcionalidades.md#f-bill-01--limites-da-versão-gratuita--mvp)): 3 ofertas + 3 necessidades não arquivadas e 5 desbloqueios/mês.
- [x] Implementar controlo de acesso a detalhes sensíveis.
- [x] Implementar desbloqueio de contactos ([F-BILL-02](./05-funcionalidades.md#f-bill-02--desbloqueio-de-contactos--mvp)): `match.unlockContact`, `match.contact` e `match.contactQuota`.

**Pós-MVP — quando o modelo comercial estabilizar:**
- [ ] Definir modelo de subscrição ([F-BILL-03](./05-funcionalidades.md#f-bill-03--subscrições--pós-mvp)); decidir em [D12](./12-decisoes-abertas.md#d12-modelo-comercial).
- [ ] Integrar fornecedor de pagamentos ([F-BILL-04](./05-funcionalidades.md#f-bill-04--integração-de-pagamentos--pós-mvp)); decidir em [D11](./12-decisoes-abertas.md#d11-fornecedor-de-pagamentos).
- [ ] Tratar eventos de pagamento de forma segura e idempotente.

**Critérios de saída (MVP):** ✅ desbloqueio verificado no servidor; ✅ contactos nunca expostos sem autorização; ✅ testes de isolamento, quota e E2E.

### Fase 7 — Preparação para produção (Workstream E)

> Execução detalhada em [18 — Execução paralela](./18-execucao-paralela.md#workstream-e--preparação-para-produção-sprint-5). Operação em [runbook](./runbook.md).

- [x] Testes unitários e de integração abrangentes (146 unitários + 35 de integração no gate final).
- [x] Testes de autorização e isolamento entre empresas (contactos, matching, admin e pesquisa).
- [x] Logs estruturados (JSON, `requestId`, redação de PII/tokens) e error tracking opcional (`SENTRY_DSN`, sem SDK).
- [ ] Monitorização e alertas (endpoints e logs prontos; configuração no fornecedor pendente — D14).
- [x] Backups e teste de recuperação: procedimento, dono, retenção e RPO/RTO definidos no runbook; primeiro *drill* de restauro tem de ser executado antes do go-live.
- [x] Gestão de segredos e variáveis de ambiente: validação no arranque, segredos fora da imagem e por ambiente.
- [ ] HTTPS (terminado no proxy; HSTS configurado na app; validar no ambiente real).
- [x] Imagem de produção (multi-stage, `standalone`, não-root) e `prisma migrate deploy` no *release* ([D29](./12-decisoes-abertas.md#d29-imagem-docker-da-app), [D33](./12-decisoes-abertas.md#d33-runtime-de-produção-da-app)).
- [x] Processo de *deploy* e *rollback* (`scripts/deploy.sh` + runbook).
- [ ] Revisão de privacidade, proteção de dados e requisitos legais.
- [x] Health checks de liveness/readiness e cabeçalhos de segurança (CSP/HSTS/nosniff/frame-ancestors/permissions; `x-powered-by` desativado).
- [x] Rate limiting decidido e documentado (memória, instância única — D25).

**Critérios de saída:** aplicação observável, recuperável e auditável em produção. A verificação final (Docker smoke, E2E no CI, restauro real e alertas) pertence ao gate de integração.

---

## 4. Primeiro objetivo concreto (marco M1)

> O primeiro marco **não** é a plataforma completa. É executar localmente uma aplicação que:

1. Arranca com **Docker**.
2. Liga ao **PostgreSQL**.
3. Executa as **migrações** Prisma.
4. **Regista** um utilizador com Better Auth.
5. Permite criar uma **empresa** (organização).
6. **Associa** o utilizador à empresa com papel `owner`.
7. **Autentica** o utilizador com uma **sessão segura**.

### Critérios de aceitação (M1)

- [ ] `docker compose up` levanta app + base de dados sem passos manuais.
- [ ] `/api/health` confirma app e ligação à base de dados.
- [ ] A aplicação serve `/pt` e `/en` com o locale correto no `<html lang>`.
- [ ] Registo cria utilizador e conta de credenciais via Better Auth.
- [ ] Criação de empresa gera organização, membro `owner` e `company_profiles` de forma idempotente.
- [ ] Login define cookie `HttpOnly` (e `Secure` em produção) com sessão em base de dados.
- [ ] Logout revoga a sessão.
- [ ] Um utilizador **não** consegue aceder a dados de outra organização (teste automatizado).

**Quando M1 estiver estável → avançar para ofertas, necessidades e matching.**

---

## 5. Dependências e ordem

```mermaid
graph LR
    F0[Fase 0<br/>Docs] --> F1[Fase 1<br/>Estrutura]
    F1 --> F2[Fase 2<br/>Base de dados]
    F2 --> F3[Fase 3<br/>Auth/Org]
    F3 --> F4[Fase 4<br/>Ofertas/Necess.]
    F4 --> F5[Fase 5<br/>Matching]
    F5 --> F6[Fase 6<br/>Monetização]
    F6 --> F7[Fase 7<br/>Produção]
```

**Nota:** o desbloqueio de contactos (Fase 6) só faz sentido depois de existir matching (Fase 5). A Fase 7 é contínua: partes (testes, logs, segredos) podem ser antecipadas.

---

## 6. O que não fazer agora

Para manter o âmbito sob controlo, **não** introduzir na primeira versão:

- Kubernetes, *service mesh* ou orquestração de contentores em produção.
- `Redis` ou cache distribuída.
- Microserviços ou separação de módulos em serviços independentes.
- Filas de mensagens e sistemas de *jobs* distribuídos.
- *WebSockets*/chat em tempo real.
- Aplicações móveis nativas.
- API REST/OpenAPI pública.
- `PostGIS`, `pgvector` ou pesquisa semântica.
- Serviço Python de IA.
- Tradução de conteúdo gerado por utilizadores e do catálogo (para além do locale por omissão).
- Mais de dois locales iniciais.
- Otimizações de desempenho sem medição.

Cada item só entra com **necessidade demonstrada** e é registado em [12 — Decisões abertas](./12-decisoes-abertas.md).

---

## 7. Definição de pronto (por fase)

Cada fase só é considerada concluída quando:

- [ ] Os critérios de saída estão satisfeitos.
- [ ] Testes relevantes existem e passam.
- [ ] Checklist de revisão cumprida ([04 §14](./04-principios-implementacao.md#14-checklist-de-revisão-definition-of-done)).
- [ ] Tipos, migrações e documentação atualizados.
- [ ] `tsc --noEmit`, lint e build passam.

---

## 8. Riscos do planeamento

| Risco | Mitigação |
|---|---|
| Crescimento de âmbito no MVP | Seguir [05](./05-funcionalidades.md) por prioridade; `Pós-MVP` fica fora |
| Dívida de segurança atrasada | Segurança na Fase 3, não "no fim" |
| Modelo de atributos rígido | `attributeDefinitions` desde a Fase 4 |
| Matching prematuro com poucos dados | Testes sintéticos e casos-limite |
| Acoplamento ao Better Auth/Prisma | Fronteiras em `src/server`; não espalhar a lib |
| Strings hardcoded dificultam o i18n | Proibir texto visível em componentes; chaves em `messages/` |
| Decisões abertas bloquearem trabalho | Rever [12](./12-decisoes-abertas.md) antes de cada fase afetada |

---

## 9. Documentos relacionados

- [01 — Visão geral](./01-visao-geral.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [12 — Decisões abertas](./12-decisoes-abertas.md)
