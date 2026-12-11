# 12 — Decisões Abertas

> Registo do que **ainda não está decidido**, com contexto, opções e o momento em que a decisão deve ser tomada. Complementa as decisões já registadas em [03 §12](./03-arquitetura.md#12-decisões-arquiteturais-registadas).

---

## 1. Como usar

- Cada decisão tem um **ID estável** (D1, D2, …), **contexto**, **opções**, **critério** e **quando decidir**.
- Quando uma decisão for tomada: marcar como resolvida, registar a escolha e a data, e remover as referências que já não se aplicam.
- Nenhuma decisão aqui deve **bloquear** uma fase **antes** do momento indicado.

---

## 2. Resolvidas

| ID | Tema | Decisão | Data |
|---|---|---|---|
| D1 | Ferramenta de migrações | **Prisma Migrate** (`migrate dev` / `migrate deploy`) | 2026-10-18 |
| D2 | Router / framework HTTP | **Next.js route handlers** + **tRPC** | 2026-10-18 |
| D3 | Integração build frontend ↔ servidor | **Next.js** com build próprio (sem Vite) | 2026-10-18 |
| D6 | Hashing de palavras-passe | **Better Auth** (algoritmo seguro por omissão) | 2026-10-18 |
| D7 | Armazenamento de sessões | **Better Auth** com sessões em base de dados | 2026-10-18 |
| D21 | Gestor de pacotes | **pnpm** | 2026-10-18 |
| D34 | Identidade de administrador da plataforma | **Allowlist `ADMIN_EMAILS`**, normalizada e com falha fechada | 2026-11-22 |

### D1. Ferramenta de migrações — resolvida
- **Decisão:** Prisma Migrate.
- **Consequência:** migrações em `prisma/migrations/`; SQL manual apenas para o que o Prisma não exprime (ex.: `GIN`).

### D2. Router / framework HTTP — resolvida
- **Decisão:** Next.js App Router para páginas e route handlers; tRPC para o contrato de domínio.
- **Consequência:** não há framework HTTP separado nem REST/OpenAPI interno.

### D3. Integração build frontend ↔ servidor — resolvida
- **Decisão:** build do Next.js; sem Vite nem manifest manual.

### D6. Hashing de palavras-passe — resolvida
- **Decisão:** delegado no Better Auth.
- **Nota:** `Argon2id` só se houver requisito de conformidade; nesse caso, configurar um *hasher* customizado.

### D7. Armazenamento de sessões — resolvida
- **Decisão:** sessões em base de dados, geridas pelo Better Auth (`session`).
- **Consequência:** revogação e expiração geridas pela biblioteca; `activeOrganizationId` na sessão.

### D21. Gestor de pacotes — resolvida
- **Decisão:** **pnpm**.
- **Consequência:** `pnpm-lock.yaml` versionado; `--frozen-lockfile` no CI.

---

## 3. Abertas por momento

| Momento | Decisões |
|---|---|
| **Fase 1** | D4 (versões), D26 (runtime de deploy), D27 (i18n) |
| **Fase 2** | D5 (estratégia de IDs), D24 (base de dados de teste) |
| **Fase 3** | D8 (email em dev), D22 (papéis/access control), D25 (rate limiting) |
| **Fase 4/5** | D9 (formato dos pesos), D10 (estratégia de cálculo), D23 (serialização de Decimal) |
| **Fase 6** | D11 (pagamentos), D12 (modelo comercial), D30 (acesso público), D31 (contactos/limites), D32 (email), D35 (verificação de email) |
| **Fase 7** | D13 (alojamento), D14 (monitorização), D15 (ficheiros), D16 (jobs), D29 (imagem Docker — removida), D33 (runtime), D34 (admin) |
| **Pós-MVP** | D17 (PostGIS), D18 (pgvector), D19 (serviço Python de IA), D20 (microserviços), D28 (tradução de conteúdo) |

> **Resolvida em 2026-11-22:** D30 (acesso público só de leitura), no Workstream A do Sprint 2. Ver §4.

---

## 4. Detalhe das decisões abertas

### D4. Versões exatas das tecnologias
- **Contexto:** fixar Node, Next.js, React, TypeScript, Prisma, Better Auth e PostgreSQL.
- **Critério:** estabilidade, suporte e compatibilidade entre Prisma/Better Auth/Next.js.
- **Quando:** Fase 1. **Impacto:** baixo/médio.

### D5. Estratégia de identificadores
- **Contexto:** IDs do domínio (`uuid` vs `cuid`) e convivência com IDs do Better Auth.
- **Decisão-base já assumida:** `String` com `@default(uuid())` no domínio.
- **Critério:** exposição segura, ordenação, desempenho de índice.
- **Quando:** Fase 2. **Impacto:** baixo (migrável com esforço).

### D8. Envio de email em desenvolvimento
- **Contexto:** verificação e recuperação necessitam de email; convites também.
- **Opções:** registo em log · *mail catcher* local (Mailhog) · fornecedor real desde o início.
- **Critério:** não bloquear desenvolvimento; não introduzir dependência paga cedo.
- **Estado:** **implementado** — provider `console` por omissão em dev/test (imprime a ligação), `smtp` para MailDev/SMTP local e `resend` em produção ([D32](#d32-fornecedor-de-email-transacional)).
- **Quando:** Fase 3. **Impacto:** baixo.

### D9. Formato dos pesos e regras de matching
- **Contexto:** os pesos por categoria têm de ser configuráveis ([08 §8](./08-matching.md#8-pesos-e-configuração)).
- **Opções:** coluna `JSONB` na categoria · tabela dedicada · ficheiro de configuração.
- **Critério:** configurável sem código, versionável, testável.
- **Quando:** Fase 4/5. **Impacto:** médio/alto.

### D10. Estratégia de cálculo do matching
- **Contexto:** quando calcular.
- **Opções:** sob pedido · pré-cálculo em lote · híbrido.
- **Critério:** latência aceitável, simplicidade, sem `jobs` distribuídos na 1ª versão.
- **Quando:** Fase 5. **Impacto:** médio.

### D11. Fornecedor de pagamentos
- **Contexto:** integrar pagamentos e, na direção em estudo, escrow para negócios geridos.
- **Opções:** Stripe · Paddle · Mangopay · outros (conforme geografia, fiscalidade e licença de escrow).
- **Critério:** suporte a subscrições, eventos assinados, escrow/payouts, KYC/AML e disponibilidade na região.
- **Quando:** Fase 6 / Pós-MVP. **Impacto:** alto.
- **Relacionado:** [22 — Modelo de negócio: comissão](./22-modelo-comissao.md).

### D12. Modelo comercial
- **Contexto:** subscrição vs. créditos vs. comissão vs. híbrido.
- **Opções:** subscrição por organização · pagamento por publicação · comissão sobre negócios geridos · combinado.
- **Critério:** alinhamento com o valor percebido; simplicidade de implementação; controlo do evento cobrável.
- **Direção em estudo (2026-12-07):** comissão sobre negócios geridos, com escrow e deal room — ver [22 — Modelo de negócio: comissão](./22-modelo-comissao.md).
- **Quando:** Fase 6. **Impacto:** alto.

### D13. Plataforma de alojamento
- **Contexto:** onde correr em produção.
- **Opções:** Vercel · contentores geridos · VPS.
- **Critério:** suporte a runtime Node com Prisma, ligações persistentes à BD, backups geridos.
- **Decisão (2026-12-11):** **Vercel** para a app e **PostgreSQL gerido (Supabase)** para os dados. Cada PR gera um preview deployment; o merge em `main` promove a produção. Não há contentores da app em produção.
- **Quando:** Fase 7. **Impacto:** médio.

### D14. Monitorização e alertas
- **Opções:** ferramenta gerida · *self-hosted*.
- **Estado (Sprint 5):** base implementada — logs JSON (`LOG_LEVEL`, `requestId`, redação), `/api/health/live` + `/api/health/ready`, e interface de error tracking com `SENTRY_DSN` opcional (HTTP, sem SDK). Falta contratar/configurar a ferramenta e os alertas (readiness, 5xx, latência, backups, ligações à BD); ver [runbook §8](./runbook.md#8-observabilidade).
- **Quando:** Fase 7. **Impacto:** baixo/médio.

### D15. Armazenamento de ficheiros
- **Contexto:** imagens/anexos de ofertas e logótipos de organização (se aplicável).
- **Quando:** Pós-MVP. **Impacto:** médio.

### D16. Jobs em background
- **Contexto:** envio de emails, recálculos, limpezas.
- **Opções:** execução no próprio processo · tabela de *jobs* · fila dedicada.
- **Quando:** Pós-MVP. **Impacto:** médio.

### D17. PostGIS
- **Contexto:** pesquisa geográfica avançada.
- **Quando:** Pós-MVP, se surgir necessidade. **Impacto:** médio.

### D18. pgvector
- **Contexto:** pesquisa semântica com embeddings.
- **Quando:** Pós-MVP. **Impacto:** médio.

### D19. Serviço Python de IA
- **Contexto:** extração/embeddings/modelos especializados.
- **Quando:** só com necessidade real. **Impacto:** alto.

### D20. Separação em microserviços
- **Contexto:** escalar módulos independentemente.
- **Quando:** só com necessidade organizacional/técnica demonstrada. **Impacto:** alto.

### D22. Papéis e access control
- **Contexto:** confirmar a configuração de `owner`/`admin`/`member`/`viewer` no Better Auth e o mapa de permissões por recurso.
- **Critério:** cobrir o produto sem sobreposição; testável.
- **Quando:** Fase 3. **Impacto:** médio.

### D23. Serialização de `Decimal`
- **Contexto:** as pontuações de matching são `Decimal(4,3)`.
- **Opções:** converter para `number` nos DTOs · serializar como string.
- **Critério:** precisão suficiente e simplicidade para a UI.
- **Quando:** Fase 5. **Impacto:** baixo.

### D24. Estratégia de base de dados de teste
- **Contexto:** testes de integração contra PostgreSQL real.
- **Opções:** base de dados dedicada por CI · Testcontainers.
- **Critério:** isolamento, velocidade, simplicidade no CI.
- **Quando:** Fase 2. **Impacto:** baixo/médio.

### D25. Armazenamento do rate limiting
- **Contexto:** sem `Redis` na primeira versão.
- **Opções:** memória do processo · tabela na base de dados · serviço externo.
- **Critério:** funcionar com uma instância; documentar limitação multi-instância.
- **Decisão (Sprint 5):** **memória por processo**, 60 mutações/min por utilizador (`src/server/platform/rate-limit.ts`), coerente com a instância única de [D33](#d33-runtime-de-produção-da-app). Limitações assumidas: N instâncias multiplicam o limite por ~N, os contadores reiniciam em cada deploy e não há defesa contra ataques distribuídos; o proxy deve limitar por IP, sobretudo `/api/auth/*`.
- **Gatilho de revisão:** ao passar para mais de uma instância, migrar para tabela PostgreSQL (com limpeza periódica) ou Redis e testar concorrência. O Better Auth mantém os seus limites de autenticação.
- **Quando:** Fase 3. **Impacto:** médio.

### D26. Runtime de deploy
- **Contexto:** Prisma e Better Auth precisam de runtime Node com acesso à base de dados.
- **Decisão-base:** **Node runtime** (não Edge) para as rotas que usam Prisma/Better Auth. O `proxy.ts` (Next.js 16+) apenas resolve locale e proteção de rotas.
- **Critério:** compatibilidade e ligações persistentes.
- **Quando:** Fase 1/7. **Impacto:** médio.

### D27. i18n: biblioteca e locales
- **Contexto:** a UI arranca em português e inglês, com rotas `/[locale]`.
- **Opções:** `next-intl` · `next-i18next` (*pages router*) · implementação própria.
- **Decisão-base:** **`next-intl`** com `pt` (default) e `en`.
- **Critério:** suporte a RSC, formatação `Intl`, negociação de locale e navegação ciente do locale.
- **Quando:** Fase 1. **Impacto:** médio.

### D28. Tradução de conteúdo
- **Contexto:** catálogo (categorias/atributos) e conteúdo gerado por utilizadores.
- **Opções:** `translations` (`JSONB`) com fallback · tabelas de tradução · não traduzir.
- **Critério:** simplicidade com dois locales; fallback previsível.
- **Quando:** Pós-MVP. **Impacto:** médio.

### D29. Imagem Docker da app — removida
- **Contexto:** durante o Sprint 5 foi criada uma imagem multi-stage com `runner` e `migrator` para um alojamento em contentores.
- **Decisão (2026-12-11):** **removida**. O deploy passou a ser integralmente na Vercel; `Dockerfile`, `.dockerignore`, `scripts/deploy.sh` e o job de CI da imagem deixaram de existir. O `docker-compose.yml` mantém-se apenas para PostgreSQL e MailDev locais.
- **Alternativa:** se for necessário self-hosting no futuro, recuperar a implementação do histórico Git e tratar o deploy como um alvo separado.
- **Quando:** Sprint 5 (removida em dezembro de 2026). **Impacto:** baixo.

### D30. Acesso público às publicações
- **Contexto:** as listagens, detalhes e perfis de empresa foram desenhados como públicos (F-DISC-01), mas a implementação atual coloca-os na área autenticada. É preciso decidir se a descoberta exige conta.
- **Opções:** público só de leitura (contactos e correspondências autenticados) · tudo autenticado · tudo público.
- **Proposta por omissão:** **público só de leitura**; ver contactos e correspondências pede sessão.
- **Critério:** SEO/descoberta vs. privacidade dos dados e simplicidade de autorização.
- **Quando:** Sprint 2 do [plano de execução](./16-plano-de-execucao.md). **Impacto:** alto.
- **Decisão (2026-11-22, Workstream A):** **público só de leitura**. `/market`, `/offers/[id]`, `/needs/[id]` e `/companies/[slug]` vivem no route group `(public)` e não exigem sessão; só devolvem `ACTIVE` e uma projeção sem contactos/`metadata`. As correspondências passaram para `/matches` (route group `(app)`, protegido no `proxy.ts`), assim como publicar e ver contactos. O mercado público tem apenas Ofertas e Necessidades; `?tab=forYou` redireciona para `/matches` ou sign-in. Implementado com `publicProcedure`, `search.listings`, canonical/OG por locale, `sitemap.ts`/`robots.ts` e testes de regressão de contactos.
- **Revisão (2026-11-26):** o mercado, detalhes de publicações e perfis de empresa passam a exigir sessão. O visitante continua a poder consultar a landing, Contacto e páginas legais. O proxy, as páginas e as procedures verificam o acesso; as rotas reservadas ficam fora do sitemap e usam `noindex`.

### D31. Contactos e limites de publicações
- **Contexto:** os contactos são partilhados com empresas que tenham uma correspondência; não há quota nem registo de desbloqueios.
- **Opções consideradas:** desbloqueio por correspondência com quota mensal · créditos por organização · contactos sempre públicos.
- **Decisão original:** **3 ofertas + 3 necessidades não arquivadas; 5 desbloqueios de contacto/mês por empresa**, registados em `MatchAccess`.
- **Estado:** **desbloqueio removido (2026-11-23)**, **limites de publicações removidos (2026-12-09)** e **contactos removidos de `match.list` (2026-12-11)**. O contacto da contraparte só é revelado por `intro.get`/`deal.get` depois de ambas as partes aceitarem; nas correspondências o campo `contact` é `null`. Não existem quotas nem limites por empresa.
- **Critério:** proteger o valor do produto sem bloquear os primeiros utilizadores.
- **Quando:** Sprint 1. **Impacto:** alto.

### D32. Fornecedor de email transacional
- **Contexto:** `sendEmail` só registava no servidor; verificação, recuperação e convites precisam de entrega real.
- **Opções:** Resend · Postmark · SES · SMTP próprio.
- **Decisão:** **Resend**, com adaptador atrás de `sendEmail` e chamada HTTP direta (`https://api.resend.com/emails`, sem SDK). `console` continua a ser o provider de dev/test; `smtp` serve MailDev local ou um servidor SMTP próprio.
- **Critério:** entregabilidade, custo, SDK simples, suporte a templates localizados.
- **Estado:** **implementado** — `src/server/platform/email/`, `EMAIL_PROVIDER`, `EMAIL_API_KEY` e `EMAIL_FROM` validados em `src/env.ts`, timeout de 5 s e uma repetição com backoff para falhas transitórias. Em produção, os logs não incluem segredo, destinatário nem tokens; em dev, o provider `console` imprime a ligação.
- **Quando:** Sprint 3. **Impacto:** médio.

### D33. Runtime de produção da app
- **Contexto:** consolida [D13](#d13-plataforma-de-alojamento) e [D29](#d29-imagem-docker-da-app--removida). O build usa Turbopack.
- **Decisão (2026-12-11):** **Vercel** (runtime Node/serverless) + **PostgreSQL gerido (Supabase)**. As migrações são aplicadas com `prisma migrate deploy` pelo workflow de migrações ou manualmente; o rollback da app é feito pela Vercel. Migrações são forward-only; rollback de BD só por restauro validado.
- **Critério:** compatibilidade com Prisma/Better Auth, preview deployments, rollback simples e menos infraestrutura para manter. Limitações (rate limit em memória por instância, cache gerido, sem contentores) em [runbook §11](./runbook.md#11-limitações-conhecidas-e-próximos-passos).
- **Quando:** Sprint 5. **Impacto:** médio.

### D34. Identidade de administrador da plataforma — resolvida
- **Decisão:** **allowlist `ADMIN_EMAILS`** no MVP, separada por vírgulas, normalizada (trim + minúsculas).
- **Falha fechada:** sem a variável, ou com a lista vazia, não existe nenhum administrador.
- **Implementação (Sprint 4, 2026-11-22):** `src/server/platform/admin.ts`, `platformAdminProcedure` em `src/server/api/trpc.ts` e guard no layout/páginas `/admin`. A UI devolve 404 fora da allowlist; as procedures devolvem `FORBIDDEN`.
- **Consequência:** os papéis de empresa (`owner`/`admin`/…​) continuam a ser apenas para organizações; não há `platformRole` na base de dados. Migrar para tabela de admins quando houver necessidade de delegação/auditoria de papéis.

### D35. Enforcement de verificação de email
- **Contexto:** `requireEmailVerification` estava desligado para não bloquear o desenvolvimento.
- **Decisão:** ligar em produção e manter desligado em dev/test; `REQUIRE_EMAIL_VERIFICATION=true|false` sobrepõe-se ao default.
- **Critério:** segurança sem atrito no desenvolvimento.
- **Estado:** **implementado** — `src/env.ts` resolve o default e `src/server/auth/index.ts` aplica-o. O login distingue `EMAIL_NOT_VERIFIED`, explica o passo e permite reenviar a confirmação sem revelar se o email existe.
- **Quando:** Sprint 3. **Impacto:** médio.

---

## 5. Decisões já tomadas (por referência)

Registadas em [03 §12](./03-arquitetura.md#12-decisões-arquiteturais-registadas): A1 monólito modular Next.js, A2 autorização em procedures + serviço, A3 dados por módulo, A4 RSC vs Client Components, A5 tRPC como contrato interno, A6 empresa = organização Better Auth + `company_profiles`, A7 Prisma como acesso a dados.

Outras decisões assumidas nesta documentação:

| Decisão | Documento |
|---|---|
| Modelo híbrido (colunas + `JSONB`) | [06 §1](./06-modelo-de-dados.md#1-visão-geral) |
| `offers` e `needs` em tabelas separadas | [06 §4.2](./06-modelo-de-dados.md#42-domínio) |
| Matching determinístico antes de IA | [08 §1](./08-matching.md#1-objetivos-e-não-objetivos) |
| tRPC apenas (sem REST/OpenAPI interno) | [07 §1](./07-api.md#1-princípios) |
| App Router + RSC por defeito | [09 §2](./09-frontend.md#2-regra-de-fronteira-rsc-vs-client-components) |
| i18n **por URL** (`/pt`, `/en`) com `next-intl` | [02 §3.4](./02-stack.md#34-internacionalização-i18n) |
| Lint/formatação com **Biome** (sem ESLint/Prettier) | [02 §2](./02-stack.md#2-stack-por-camada) |
| Vercel + PostgreSQL gerido; Compose só para dev local | [02 §7](./02-stack.md#7-infraestrutura-e-ambiente) |
| PostgreSQL 18 | [02 §9](./02-stack.md#9-versões-mínimas-proposta) |
| `proxy.ts` (Next.js 16+) em vez de middleware | [09 §4](./09-frontend.md#4-estrutura-de-pastas) |
| Idioma inicial pt-PT | [09 §10](./09-frontend.md#10-i18n-e-formatação) |

---

## 6. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [11 — Planeamento](./11-planeamento.md) · [13 — Revisão de consistência](./13-revisao-consistencia.md)
