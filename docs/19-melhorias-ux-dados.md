# 19 — Melhorias de UX, fluxos e dados (Sprint 6)

> **Documento operacional.** Traduz a revisão de produto/UX de 2026-11-22 em três workstreams paralelos. Complementa o [plano de execução](./16-plano-de-execucao.md) e o [quadro de execução paralela](./18-execucao-paralela.md); não altera as decisões de arquitetura.
>
> **Estado (2026-11-22):** concluído e integrado em `integration/sprint6-ux` (A → C → B). Gate final verde; ver §9.

---

## 1. Contexto e evidência

A revisão foi feita sobre a app integrada, a 1440 px e 390 px, com dados reais do catálogo. Evidência principal:

- O mercado é **uma página** (`/market`) com três tabs; `/offers` e `/needs` são redirects. O header tem três links para a mesma página.
- A criação de oferta e necessidade usa o **mesmo** `ListingForm`; as duas rotas são wrappers finos.
- Com sessão, o CTA “Ver correspondências” do detalhe aponta para `/market?tab=offers` em vez das correspondências.
- Em mobile, o painel de filtros ocupa ~551 px e os resultados começam abaixo da primeira dobra; no detalhe, a caixa de contacto aparece a ~1479 px.
- Localização, tipo, material, capacidade, certificações (da empresa), temperatura e disponibilidade são filtrados no cliente sobre as páginas carregadas; “Maior capacidade” também.
- Uma publicação `PAUSED` é editada como “Rascunho” (o select não tem `PAUSED`).
- “Arquivar” dispara sem confirmação nem undo.
- A quota é verificada fora da transação de criação.
- O mercado/pesquisa usam `createdAt`, não uma data de publicação.

**Não é objetivo desta iteração:** redesenhar a identidade visual, substituir o matching determinístico, adicionar PostGIS, pagamentos, notificações ou um vector DB dedicado.

---

## 2. Workstream A — Descoberta e correspondências

**Objetivo:** separar “mercado público” de “correspondências”, corrigir o caminho detalhe → contacto e tornar a navegação de tabs previsível.

| ID | Tarefa | Ficheiros principais | Aceitação |
|---|---|---|---|
| **A1** | Criar `/[locale]/matches` autenticada (RSC + `DiscoverMatches`), protegida no `proxy.ts`, com link em `AppNav` e nos KPIs/dashboard | `src/app/[locale]/(app)/matches/page.tsx`, `src/proxy.ts`, `app-nav.tsx`, `company/page.tsx` | Sem sessão → sign-in com `next=/matches`; com sessão → lista de correspondências |
| **A2** | Tirar “Para ti” do mercado público; tabs passam a Ofertas/Necessidades. `?tab=forYou` redireciona para `/matches` (ou sign-in) | `market-tabs.tsx`, `market/page.tsx` | Mercado público só com dois modos; sem CTA de matching escondido numa tab |
| **A3** | Tabs com histórico e teclado: `push` em vez de `replace`, sincronização com `searchParams`, setas/Home/End, roving tabindex | `market-tabs.tsx` | Back volta à tab anterior; teclado funciona; URL partilhável |
| **A4** | CTA do detalhe: autenticado → `/matches?offer={id}` ou `?need={id}`; visitante → `/sign-in?next=/offers/{id}` ou `/needs/{id}` | `listing-detail.tsx` | Nenhum caminho perde a publicação após login; CTA leva ao match certo |
| **A5** | `DiscoverMatches` lê `offer`, `need` e `company` do URL; filtro inicial, chip “filtro ativo” e limpar; atualiza URL ao mudar o filtro | `discover-matches.tsx` | Deep link filtra a correspondência certa; filtro partilhável |
| **A6** | Header público: “Mercado” uma vez; remover “Ofertas”/“Necessidades” duplicados. Área autenticada: “Correspondências” | `site-header.tsx`, `app-nav.tsx` | Uma entrada por destino; sem três links para a mesma página |
| **A7** | CTA da empresa: autenticado → `/matches?company={slug}`; visitante → sign-in com `next` para a empresa | `companies/[slug]/page.tsx`, `listing-detail.tsx` | Contacto da empresa chega às correspondências daquela empresa |
| **A8** | Testes: E2E de CTA do detalhe, login com `next`, tabs/back, `/matches` sem sessão | `e2e/matches.spec.ts` | Specs escritos; gate de integração corre |
| **A9** | Docs 05/07/09/12 conforme a nova IA | docs | Nenhum doc diz que “Para ti” é tab do mercado |

**Não toca em:** `public-listings.tsx`, `listing-form.tsx`, `archive-button.tsx`, `search/**`, `prisma/schema.prisma`, serviços de ofertas/necessidades.

---

## 3. Workstream B — Publicação e gestão

**Objetivo:** tornar publicar, editar, pausar e arquivar previsível, com validação e limites visíveis.

| ID | Tarefa | Ficheiros principais | Aceitação |
|---|---|---|---|
| **B1** | Página `/company/publish` com duas escolhas: “Tenho capacidade disponível” → oferta; “Preciso de capacidade” → necessidade. CTA nas listas e no company nav | `(app)/company/publish/page.tsx`, `company/offers/page.tsx`, `company/needs/page.tsx`, `company-nav.tsx` | Um único ponto de entrada; as rotas antigas continuam a funcionar |
| **B2** | Arquivar com confirmação específica (nome + consequência). Esconder editar/arquivar em publicações `ARCHIVED` | `archive-button.tsx`, listas de ofertas/necessidades | Nenhum clique único remove publicação; arquivadas ficam em leitura |
| **B3** | Estado do formulário: incluir `PAUSED`; `ARCHIVED` em leitura (sem submit); rótulo do botão coerente (“Guardar rascunho”, “Publicar”, “Guardar alterações”) | `listing-form.tsx`, páginas de edição | Editar uma pausada mostra “Em pausa” e guarda corretamente; arquivada não é editável |
| **B4** | Validação por campo: `required` nos atributos obrigatórios, `aria-invalid`, `aria-describedby`, erro junto ao campo, foco no primeiro erro; placeholder de array em `pt`/`en` | `listing-form.tsx`, `messages/*` | Erros visíveis e acessíveis; sem string hardcoded |
| **B5** | Mudar de categoria com valores preenchidos pede confirmação antes de limpar | `listing-form.tsx` | Sem perda silenciosa de dados |
| **B6** | Quota visível: “2/3 publicações” nas listas e no formulário; quando cheio, CTA para arquivar em vez de só 403 | páginas de listas/formulário, `billing/limits.ts` | Utilizador sabe o limite antes de tentar |
| **B7** | Testes: E2E de arquivar com confirmação, editar pausada, validação de atributo obrigatório, quota | `e2e/publish.spec.ts`, unitários | Gate verde |
| **B8** | Docs 05/09 conforme o novo fluxo | docs | Publicar/editar/pausar/arquivar documentados |

**Não toca em:** `public-listings.tsx`, `market-tabs.tsx`, `listing-detail.tsx`, `search/**`, `prisma/schema.prisma`, `offers/service.ts`/`needs/service.ts` (exceto se estritamente necessário; nesse caso, só acrescentar funções no fim).

---

## 4. Workstream C — Pesquisa e dados

**Objetivo:** tirar os filtros/facetas do cliente, colocar a pesquisa em SQL sobre todo o catálogo e corrigir data de publicação e quota concorrente.

| ID | Tarefa | Ficheiros principais | Aceitação |
|---|---|---|---|
| **C1** | `publishedAt` em `Offer`/`Need` + migração com backfill (`createdAt` para `ACTIVE`), índice `(status, publishedAt DESC, id)`; usar no sort “recentes”, boost de recência e sitemap | `prisma/schema.prisma`, migração, `search/repository.ts`, `offers/service.ts`, `needs/service.ts`, `sitemap.ts` | Rascunho publicado hoje aparece como recente; detalhe/sitemap coerentes |
| **C2** | Filtros server-side: `location`, `type`, `material`, `minCapacity`, `certifications`, `temperature`, `availability`, `sort=capacity` no `search.listings`; SQL parametrizado sobre JSONB/perfil (certificações via empresa) | `search/types.ts`, `query.ts`, `repository.ts`, `service.ts`, `routers/search.ts` | Filtrar devolve resultados de todo o catálogo, não só da página carregada |
| **C3** | `total` + facetas (categorias, localizações, tipos, materiais, certificações, disponibilidade) calculados sobre `ACTIVE`; UI usa facetas em vez de opções derivadas dos cards | `search/**`, `public-listings.tsx` | Contagem e opções corretas; “sem resultados” não é falso |
| **C4** | UI: enviar todos os filtros/ordenação ao servidor; remover `filteredItems`/`visibleItems` de cliente (exceto demo `radius`/`verified`); filtros em sheet/drawer no mobile; pesquisa no topo | `public-listings.tsx`, `messages/*` | Mobile vê resultados sem passar por 551 px de filtros; sort “Maior capacidade” é global |
| **C5** | Índices: GIN em `attributes` (`jsonb_path_ops`), expressões para `productionType`/`storageType`/`equipmentType`/`availability`, GIN em `materials`, expressões numéricas/booleanas para capacidade/temperatura; documentar `CREATE INDEX CONCURRENTLY` em produção | migração | `EXPLAIN` usa índice no filtro; migração limpa aplica |
| **C6** | Quota concorrente: `SELECT ... FOR UPDATE` na organização (ou advisory lock) dentro da transação antes do `count`; remover a verificação fora da transação | `billing/limits.ts`, `offers/service.ts`, `needs/service.ts` | Duas criações concorrentes não passam de 3 |
| **C7** | Testes: integração de filtros/facetas/total, `publishedAt`, quota concorrente (best effort), unitários do query builder | `search/*.integration.test.ts`, `billing/*.test.ts` | Gate verde |
| **C8** | Docs 07/17/09 + nota operacional de índices | docs | Contrato `search.listings` atualizado |

**Não toca em:** `market-tabs.tsx`, `listing-detail.tsx`, `listing-form.tsx`, `archive-button.tsx`, `matches/**`, admin/email.

---

## 5. Regras de integração

- Cada agente edita **apenas** o seu worktree e a sua BD; nada de merge/push/PR.
- Dono por ficheiro; se precisar de um ficheiro de outro workstream, **não editar**: registar no relatório e deixar para a integração.
- `messages/pt.json` e `messages/en.json` são partilhados: diffs pequenos, sem reformatar.
- `public-listings.tsx` pertence a **C**; `listing-detail.tsx`/`market-tabs.tsx`/`matches` a **A**; `listing-form.tsx`/`archive-button.tsx` a **B**.
- `offers/service.ts`/`needs/service.ts` pertencem a **C** nesta iteração (publishedAt + quota). B não os edita.
- O agente principal integra por **A → C → B** (A e C tocam no mercado/dados; B é sobretudo formulários), corre lint/tipos/unitários/integração, depois build e E2E.

## 6. Gate final

| Verificação | Esperado |
|---|---|
| `pnpm lint` / `pnpm typecheck` | 0 erros |
| `pnpm test` | todos verdes, com novos testes de query/validação |
| `pnpm test:integration` | filtros, facetas, `publishedAt`, quota |
| `pnpm build` | exit 0 |
| `pnpm test:e2e` | specs novos de matches, publish e mobile |
| Revisão manual 390/1440 | mercado com resultados acima da dobra; CTA do detalhe correto; pausada correta; arquivar confirmado |

## 7. Fora desta iteração

- Re-embedding automático quando a categoria/atributos mudam (P2; registar em 17).
- Tabela dedicada de contactos (P2; docs/10).
- SEO canónico/`ItemList` das listagens (P2).
- Completude do perfil numa só fórmula (P2).
- Rate limiting de leitura pública e pesquisa (P2).

## 8. Documentos relacionados

- [16 — Plano de execução](./16-plano-de-execucao.md) · [18 — Execução paralela](./18-execucao-paralela.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [07 — API](./07-api.md) · [09 — Frontend](./09-frontend.md)
- [17 — Pesquisa e vector search](./17-pesquisa-vector-search.md) · [runbook](./runbook.md)

## 9. Resultado do gate final (2026-11-22)

| Verificação | Resultado |
|---|---|
| `pnpm lint` | ✅ 238 ficheiros, 0 erros |
| `pnpm typecheck` | ✅ 0 erros |
| `pnpm test` | ✅ 29 ficheiros, 156 testes |
| `pnpm test:integration` | ✅ 7 ficheiros, 49 testes (serializado) |
| `pnpm build` | ✅ exit 0 |
| `pnpm test:e2e` | ✅ 30/30 testes |
| Migração | ✅ `20261122212725_ux_search_data` aplicada |
| Revisão manual | ✅ mercado com resultados, `/matches`, pausada, arquivo, validação |

**Ajustes feitos no gate:**

- Os testes de integração passaram a correr em série (`fileParallelism: false`) porque partilham a mesma BD.
- O teste de paginação passou a filtrar pela categoria criada, para não apanhar dados de execuções anteriores.
- O teste de “fresagem” passou a usar “fresagem precisão”, porque os sinónimos expandem para “torneamento” de propósito.
- O teste de foco passou a verificar o **primeiro** atributo inválido, não um atributo fixo.
- `next` no proxy deixou de incluir o locale; o teste de redirecionamento foi atualizado para `/account`.
- Páginas que leem sessão/quota (`/company/publish`, `/company/offers/new`, `/company/needs/new`) usam `instant = false`.
- O mercado e os detalhes ignoram listagens órfãs (organização removida fora do fluxo) em vez de rebentar.
