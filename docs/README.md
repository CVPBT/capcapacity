# Documentação — CapCapacity

Documentação de referência da **Plataforma B2B de Partilha de Capacidade**, mantida ao longo da implementação. O objetivo é fixar objetivos, decisões, fronteiras e expectativas para que o desenvolvimento avance de forma consistente e verificável.

---

## 1. Estado e âmbito desta documentação

- **Estado:** MVP autenticado, descoberta pública, matching, deals geridos, admin/legal e preparação de produção implementados. A pesquisa lexical está em produção; a pesquisa híbrida (lexical + vetorial) foi validada tecnicamente na Fase 1 e aguarda julgamentos de relevância no *golden set*. Estado detalhado em [18 — Execução paralela](./18-execucao-paralela.md) e [19 — Melhorias de UX e dados](./19-melhorias-ux-dados.md); decisão em [ADR 0001](./adr/0001-vector-search.md).
- **Stack de referência:** Next.js (App Router) + TypeScript, tRPC, Prisma, Better Auth, PostgreSQL, Tailwind CSS + shadcn/ui.
- **Objetivo:** servir de contrato interno entre quem concebe, implementa e revê o projeto.
- **Manutenção:** qualquer decisão que altere comportamento deve ser refletida aqui **antes** de chegar ao código (ver [Princípios de Implementação](./04-principios-implementacao.md#13-documentação-e-evolução)).

---

## 2. Como ler (ordem sugerida)

| # | Documento | Porquê ler |
|---|---|---|
| 00 | [Primeiros passos](./00-primeiros-passos.md) | Pôr a app a correr na tua máquina (setup local) |
| 01 | [Visão geral](./01-visao-geral.md) | Perceber o problema, o âmbito e o vocabulário |
| 02 | [Stack](./02-stack.md) | Saber com que tecnologias trabalhamos |
| 03 | [Arquitetura](./03-arquitetura.md) | Entender a forma da aplicação e as fronteiras |
| 04 | [Princípios de implementação](./04-principios-implementacao.md) | Regras de trabalho e convenções |
| 05 | [Funcionalidades](./05-funcionalidades.md) | O que o produto faz, por prioridade |
| 06 | [Modelo de dados](./06-modelo-de-dados.md) | Como os dados são organizados |
| 07 | [API](./07-api.md) | Contratos tRPC entre UI e servidor |
| 08 | [Matching](./08-matching.md) | O motor de correspondência |
| 09 | [Frontend](./09-frontend.md) | App Router, RSC vs Client Components |
| 10 | [Segurança](./10-seguranca.md) | Autenticação, autorização e isolamento |
| 11 | [Planeamento](./11-planeamento.md) | Em que ordem construímos |
| 12 | [Decisões abertas](./12-decisoes-abertas.md) | O que ainda não está decidido |
| 13 | [Revisão de consistência](./13-revisao-consistencia.md) | Como a documentação foi verificada |
| 14 | [Design system](./14-design-system.md) | Tokens, componentes e regras visuais |
| 15 | [Mockups do MVP](./15-mockups-mvp.md) | Ecrãs essenciais e dados de demonstração |
| 16 | [Plano de execução](./16-plano-de-execucao.md) | O que fazer a seguir, por sprint, com critérios de aceitação |
| 17 | [Pesquisa e vector search](./17-pesquisa-vector-search.md) | Research, decisão, arquitetura e custos da pesquisa híbrida |
| 17a | [PoC de vector search](./17a-vector-search-poc.md) | Plano de PoC, golden set e critérios go/no-go |
| 17b | [Resultados da PoC](./17b-poc-results.md) | Métricas, avaliação e conclusões da PoC |
| 18 | [Execução paralela](./18-execucao-paralela.md) | Quadro canónico de tarefas, 5 workstreams, donos de ficheiros e gates de integração |
| 19 | [Melhorias de UX e dados](./19-melhorias-ux-dados.md) | Sprint 6: correspondências, publicação, pesquisa server-side e dados |
| 20 | [Redesign visual](./20-redesign-visual.md) | Direção, tokens, páginas redesenhadas e validação 1440/390 |
| 21 | [Piloto de publicação: Armazenagem](./21-publicacao-armazenagem.md) | Slice vertical de publicação por categoria |
| 22 | [Modelo de negócio: comissão](./22-modelo-comissao.md) | Comissão sobre negócios geridos, escrow, incentivos e não-circunvenção |
| 23 | [Deals geridos: Fase 1](./23-deals-fase-1.md) | Introdução, deal room, pagamento manual e comissão |
| 24 | [Auditoria de deals e contactos](./24-deals-audit.md) | Riscos de contacto, autorização, flag, cache e testes |
| 25 | [Termos de deals geridos](./25-managed-deals-terms.md) | Termos, comissão e não-circunvenção |
| 26 | [Embeddings na Cloudflare](./26-embeddings-cloudflare.md) | Workers AI, cron na Vercel/Cloudflare, backfill e rollout |
| 27 | [Revisão de UX: Negócios](./27-revisao-ux-deals.md) | Hierarquia de ações e informação, fecho, confirmação e feedback |
| 28 | [Reset do cenário de demonstração](./28-demo-reset.md) | Reset local e Supabase do cenário demo |
| — | [Runbook de produção](./runbook.md) | Deploy, rollback, backups/restauro, staging, health, logs e rate limiting |

### ADRs

| # | Decisão | Estado |
|---|---|---|
| [0001](./adr/0001-vector-search.md) | Pesquisa vetorial: lexical primeiro, pgvector condicional, sem vector DB dedicado | `proposed` |

### Perfis

| Perfil | Começa por |
|---|---|
| Desenvolvimento | [00](./00-primeiros-passos.md) → [03](./03-arquitetura.md) → [04](./04-principios-implementacao.md) → [06](./06-modelo-de-dados.md) → [07](./07-api.md) → [09](./09-frontend.md) → [10](./10-seguranca.md) |
| Produto | [01](./01-visao-geral.md) → [05](./05-funcionalidades.md) → [08](./08-matching.md) → [16](./16-plano-de-execucao.md) → [18](./18-execucao-paralela.md) → [19](./19-melhorias-ux-dados.md) |
| Operações | [Runbook](./runbook.md) → [10](./10-seguranca.md) → [28](./28-demo-reset.md) |

---

## 3. Organização por eixos

Os documentos estão agrupados nos cinco eixos do plano:

| Eixo | Documentos |
|---|---|
| **Stack** | [02 — Stack](./02-stack.md) |
| **Arquitetura a seguir** | [03 — Arquitetura](./03-arquitetura.md), [06 — Modelo de dados](./06-modelo-de-dados.md), [07 — API](./07-api.md), [08 — Matching](./08-matching.md), [09 — Frontend](./09-frontend.md) |
| **Princípios de implementação** | [04 — Princípios](./04-principios-implementacao.md), [10 — Segurança](./10-seguranca.md) |
| **Main features** | [05 — Funcionalidades](./05-funcionalidades.md) |
| **Planeamento** | [11 — Planeamento](./11-planeamento.md), [12 — Decisões abertas](./12-decisoes-abertas.md) |
| **Meta** | [01 — Visão geral](./01-visao-geral.md), [13 — Revisão de consistência](./13-revisao-consistencia.md) |

---

## 4. Regras de precedência (resolução de conflitos)

Quando dois documentos divergirem, prevalece a seguinte ordem:

1. [**04 — Princípios de implementação**](./04-principios-implementacao.md) e [**10 — Segurança**](./10-seguranca.md) (não negociáveis).
2. [**03 — Arquitetura**](./03-arquitetura.md).
3. [**06 — Modelo de dados**](./06-modelo-de-dados.md) e [**07 — API**](./07-api.md).
4. Restantes documentos.
5. [**11 — Planeamento**](./11-planeamento.md) (ordem de execução, não de desenho).

Qualquer conflito detetado deve ser resolvido editando o documento de menor precedência e registado em [13 — Revisão de consistência](./13-revisao-consistencia.md).

---

## 5. Convenções desta documentação

- **Idioma:** português (pt-PT), com termos técnicos em inglês quando são o nome canónico (ex.: `matching`, `tRPC`, `JSONB`).
- **TypeScript/API:** `camelCase` para campos, variáveis e inputs tRPC.
- **Base de dados:** tabelas em `snake_case` (via `@@map` no Prisma); colunas seguem o mapeamento do Prisma (`camelCase`), tal como o schema do Better Auth.
- **Rotas:** `kebab-case` em inglês (ex.: `/app/needs/new`).
- **Níveis de obrigatoriedade:**
  - **DEVE / NÃO DEVE** — requisito obrigatório.
  - **DEVERIA** — recomendação forte, desvios devem ser justificados.
  - **PODE** — opcional.
- **Prioridade de funcionalidades:** `MVP`, `Pós-MVP`, `Futuro`.
- **i18n:** nenhuma string visível ao utilizador é escrita diretamente em componentes; usa-se `next-intl` e ficheiros em `messages/`.
- **Rastreabilidade:** cada documento termina com ligações para os documentos relacionados.

---

## 6. Glossário canónico

Terminologia fixada para todo o projeto (detalhe em [01 — Visão geral](./01-visao-geral.md#8-glossário)):

| Termo | Significado |
|---|---|
| **Capacidade** | Recurso produtivo, logístico ou de serviço que uma empresa pode disponibilizar. |
| **Oferta (`offer`)** | Anúncio de capacidade disponibilizada. |
| **Necessidade (`need`)** | Anúncio de capacidade procurada. |
| **Categoria** | Classificação de capacidade que determina os atributos aplicáveis. |
| **Atributo** | Propriedade configurável de uma categoria, guardada em `JSONB`. |
| **Empresa / Organização** | Tenant do produto. Implementada como `organization` do Better Auth, com perfil em `company_profiles`. |
| **Associação (`member`)** | Relação utilizador ↔ empresa com um papel, gerida pelo plugin de organizações do Better Auth. |
| **Procedure** | Operação tRPC tipada, equivalente a um endpoint. |
| **Matching** | Processo de encontrar correspondências entre ofertas e necessidades. |
| **Compatibilidade / Cobertura / Confiança** | As três pontuações distintas do matching. |
| **Contacto protegido** | Dado de contacto partilhado apenas com empresas que tenham uma correspondência. |
| **Locale** | Idioma/região da interface (ex.: `pt`, `en`), resolvido por rota e usado em datas, números e emails. |

---

## 7. Rastreabilidade com o plano original

O plano inicial está integralmente refletido nesta pasta, com a stack atualizada:

| Secção do plano | Onde ficou |
|---|---|
| 1. Objetivo | [01 — Visão geral](./01-visao-geral.md) |
| 2. Stack | [02 — Stack](./02-stack.md) |
| 3. Arquitetura | [03 — Arquitetura](./03-arquitetura.md) |
| 4. Frontend | [09 — Frontend](./09-frontend.md) |
| 5. Base de dados | [06 — Modelo de dados](./06-modelo-de-dados.md) |
| 6. Acesso à base de dados | [04 — Princípios](./04-principios-implementacao.md), [06](./06-modelo-de-dados.md) |
| 7. Autenticação e segurança | [10 — Segurança](./10-seguranca.md) |
| 8. Matching | [08 — Matching](./08-matching.md) |
| 9. Monetização | [05 — Funcionalidades](./05-funcionalidades.md), [08](./08-matching.md) |
| 10. IA | [08 — Matching](./08-matching.md), [12 — Decisões abertas](./12-decisoes-abertas.md) |
| 11. Contratos da API | [07 — API](./07-api.md) |
| 12. Ordem de implementação | [11 — Planeamento](./11-planeamento.md) |
| 13. Decisões futuras | [12 — Decisões abertas](./12-decisoes-abertas.md) |
| 14. Princípios | [04 — Princípios](./04-principios-implementacao.md) |
| 15. Primeiro objetivo | [11 — Planeamento](./11-planeamento.md#4-primeiro-objetivo-concreto-marco-m1) |
