# 24 — Auditoria de segurança e produto: deals geridos e contactos

> **Estado:** auditoria sobre a working tree de `feat/managed-deals` em
> 2026-12-07. O HEAD é `a3d0d938`, mas existem alterações não commitadas de
> outros agentes (schema, migração, routers, serviços e UI de deals). As
> referências de linha são as do snapshot auditado; o ficheiro pode continuar a
> mudar.
> **Natureza:** relatório. Esta auditoria não alterou servidor, UI, mensagens,
> schema nem fez commit. Não foram executados testes de integração/E2E; as
> conclusões são de inspeção estática do código e dos testes existentes.
> **Âmbito:** exposição de contactos, autorização por organização, riscos da
> flag `MANAGED_DEALS_ENABLED`, pontos de integração da Fase 1, matriz de testes
> e compatibilidade com `Match`/`Offer`/`Need` e com a UI atual.
> **Não é aconselhamento jurídico.** Comissão, escrow, retenção e cláusulas
> contratuais exigem validação jurídica e de um prestador de pagamentos
> licenciado.

---

## 0. Sumário executivo

**O que já está bem**

- O schema e a migração de deals existem (`prisma/schema.prisma:423-625`;
  `prisma/migrations/20261207214145_add_managed_deals/migration.sql:1-269`).
- `intro.get` só devolve contacto depois de `contactRevealedAt` e dos dois
  `*TermsAcceptedAt` (`src/server/modules/deals/intro.ts:125-156`, `:299-326`);
  `intro.list` não devolve contacto (`intro.ts:259-296`);
  `deal.list` não devolve contacto (`src/server/modules/deals/deal.ts:459-486`);
  `getDealForAdmin` devolve `contact: null` (`deal.ts:446-456`, `:360-405`).
- O acesso a deals é filtrado por organização na query
  (`deal.ts:407-438`, `:472-499`), e as transições de estado são validadas no
  servidor (`src/server/modules/deals/state.ts:11-96`).
- `deal.markPayment` está em `platformAdminProcedure`
  (`src/server/api/routers/deal.ts:111-127`), pelo que uma organização não
  consegue marcar pagamentos.
- Os testes de integração cobrem a revelação após aceitação, ausência de
  contacto nas listas, isolamento de terceiros, pagamentos e reviews
  (`src/server/modules/deals/deals.integration.test.ts:214-632`).

**Riscos críticos encontrados**

1. **A UI de deals é inteiramente mock e não está ligada ao servidor.**
   `/introductions` e `/deals/[id]` importam `mock-data`
   (`src/app/[locale]/(app)/introductions/page.tsx:5-11`, `:40-46`;
   `src/app/[locale]/(app)/deals/[id]/page.tsx:8`, `:28`, `:54`). Não há
   `requireSession`/organização na página (o layout `(app)` só exige sessão),
   nem gate da flag. Os contactos fictícios existem no payload do cliente.
2. **O contrato de UI transporta contacto antes da revelação.** O tipo
   `Introduction` exige `contact` (`src/features/deals/types.ts:108-123`) e
   `IntroRequestTarget` também (`:101-106`). `IntroductionsView` guarda
   `contact: requestTarget.contact` num pedido ainda por aceitar
   (`src/features/deals/components/introductions-view.tsx:89-117`), e
   `IntroCard` só esconde no render (`intro-card.tsx:60-62`, `:170-219`). Isto
   é exatamente o padrão que `docs/10-seguranca.md:166` proíbe: ocultar na UI
   não é autorização.
3. **`intro.request` não exige uma correspondência válida nem aceitação
   explícita dos termos.** O serviço só verifica que a listagem está `ACTIVE` e
   que não é da própria organização (`intro.ts:179-198`), e grava
   `fromTermsAcceptedAt: now` sem `acceptTerms` no input (`intro.ts:233-243`;
   router `src/server/api/routers/intro.ts:19-29`). Qualquer organização pode
   pedir introdução a qualquer listagem ativa; o checkbox do diálogo é apenas
   local (`intro-request-dialog.tsx:43-61`, `:188-206`). Isto permite
   *contact farming* e enfraquece a prova contratual.
4. **`intro.message` é mostrado ao destinatário antes da aceitação.** O
   `introductionSelect` inclui `message` (`intro.ts:22-40`), o DTO devolve-o
   (`intro.ts:46-62`, `:94-120`) e o cartão renderiza-o
   (`intro-card.tsx:99-103`). Um requerente pode escrever o seu email/telefone
   na mensagem e contornar o gate.
5. **A flag só corta `match.list`; não desliga o fluxo.** `listMatches` usa a
   flag para devolver `contact: null` (`src/server/modules/matching/service.ts:165-168`,
   `:272-274`, `:319-321`), mas `intro.*`, `deal.*` e `review.*` continuam
   registados e operacionais; as páginas `/introductions` e `/deals` também.
   Desligar a flag depois do lançamento reabre os contactos de `match.list`
   (`docs/23-deals-fase-1.md:117`), incluindo pares pending/declined/expired.
6. **Review é permitida em `ACCEPTED`, antes de `COMPLETED`.** `canReviewDeal`
   aceita `ACCEPTED` e `COMPLETED` (`state.ts:94-96`), e o teste cria reviews
   antes de libertar os pagamentos
   (`deals.integration.test.ts:532-568`). `Review.publishedAt` tem default
   `now()` (`schema.prisma:587-607`), pelo que a review é considerada publicada
   imediatamente, sem gate de publicação, antes de a transação estar concluída.
   Isto contradiz o objetivo “review após conclusão”.
7. **Cascatas apagam histórico financeiro.** `Introduction`/`Deal` usam
   `onDelete: Cascade` para organização e listagem
   (`schema.prisma:494-550`); `DealEvent`, `Review` e `CommissionInvoice` também
   caem com o deal (`:571-624`; migração `:177-214`). A eliminação da última
   conta/organização (`src/server/auth/index.ts:34-78`, `:140-145`) apaga
   intros, deals, eventos, reviews e faturas.
8. **Cache cross-user continua por resolver.** `staleTime` 30 s
   (`src/lib/trpc/react.tsx:13-18`), provider persistente no layout de locale
   (`src/app/[locale]/layout.tsx:68`) e sign-out sem `queryClient.clear()`
   (`src/features/account/components/sign-out-button.tsx:14-19`). Um segundo
   utilizador no mesmo separador pode ver dados do primeiro durante a janela
   de cache.
9. **Duplicação de intros não é impedida por constraint.** A verificação é
   `findFirst` por direção (`intro.ts:205-230`), sem índice único parcial; duas
   chamadas concorrentes ou duas direções opostas podem criar intros ativas
   duplicadas. `Deal.introductionId` é único, mas isso permite dois deals para o
   mesmo par se existirem duas intros aceites.
10. **`deal.create` aceita os termos unilateralmente.** Cria o deal já em
    `TERMS_ACCEPTED` (`deal.ts:631-680`), sem uma ação da contraparte para
    aceitar valor/âmbito/milestones. O `DRAFT` existe no enum mas não é usado
    (`deal.ts:646`; `deal.ts` router `:43-128`).

**Observações**

- O servidor está bastante melhor do que a UI: `intro.list`/`deal.list` não
  devolvem contacto e `intro.get`/`deal.get` só revelam após os dois termos.
  O problema é o contrato de UI, o pedido de introdução e a ausência de gates
  no fluxo.
- A flag não está em `src/env.ts` nem em `.env.example`; é lida diretamente por
  `src/server/modules/deals/config.ts` (sem `server-only`).
- A cópia de contacto em `organization.metadata` continua a não poder ser
  limpa por causa do merge com `undefined`
  (`src/server/api/routers/organization.ts:75-89`;
  `src/features/company/components/company-profile-form.tsx:136-145`).

---

## 1. Inventário: onde os contactos podem chegar ao cliente

### 1.1 `match.list` — comportamento atual

`src/server/modules/matching/service.ts`:

- `:80-88` — `organizationSelect` inclui `metadata: true`;
- `:104-107` — `counterpartContact()` transforma metadata em
  `{ name, email, phone }`;
- `:165-168` — `const exposeContacts = !isManagedDealsEnabled()`;
- `:272-274` e `:319-321` — `contact` só é preenchido se `exposeContacts`;
- `:28-59` — `MatchItem.contact` é `ProtectedContact | null`.

`src/server/api/routers/match.ts:19-42` devolve a lista integral. Com a flag
**desligada** (default), o comportamento legado mantém-se: contacto direto em
todos os pares. Com a flag **ligada**, todos os pares têm `contact: null`,
mesmo que exista uma introdução já aceite; o contacto passa a ser obtido por
`intro.get`/`deal.get`.

Consequências:

- o payload de `/matches` continua a incluir todos os pares; a UI filtra no
  cliente (`discover-matches.tsx:287`, `:293`);
- a UI de `/matches` não foi alterada para o novo fluxo: `ContactAside` continua
  a ser o único caminho de contacto (`:540`, `:780`, `:864-916`), e não há CTA
  “pedir introdução” no cartão de match;
- o dashboard da empresa chama `match.list` no servidor
  (`src/app/[locale]/(app)/company/page.tsx:63-68`), mas não serializa o
  contacto; é uma chamada desnecessária, não uma fuga.

Testes atuais:

- `src/server/modules/deals/deals.integration.test.ts:294-322` — flag ligada
  devolve `null`; flag desligada devolve o contacto legado;
- `src/server/modules/matching/service.integration.test.ts:144-197` — assume o
  comportamento legado; falha se a flag estiver ligada no ambiente de teste.

### 1.2 `intro.get` / `intro.list` / `intro.accept`

`src/server/modules/deals/intro.ts`:

- `:22-40` — `introductionSelect` inclui `message`, listagens e organizações,
  mas não inclui contactos;
- `:46-62` — `IntroductionDto` não tem `contact`;
- `:64-66` — `IntroductionWithContact` acrescenta `contact` apenas para
  `get`/`accept`;
- `:125-156` — `termsRevealed` exige `contactRevealedAt`,
  `fromTermsAcceptedAt` e `toTermsAcceptedAt`; depois lê a metadata da
  contraparte;
- `:299-326` — `getIntroduction` filtra por parte e devolve `contact`;
- `:329-447` — `acceptIntroduction` permite a qualquer das partes confirmar os
  seus próprios termos; só grava `contactRevealedAt` quando ambos os
  `*TermsAcceptedAt` existem. O requerente já tem `fromTermsAcceptedAt` desde o
  pedido; o destinatário confirma `toTermsAcceptedAt` aqui;
- `:437-504` — `declineIntroduction`.

O servidor está correto na projeção: `intro.list` não devolve contacto e
`intro.get` só o devolve depois dos dois termos. Pontos a rever:

- `acceptIntroduction` devolve o contacto na resposta de aceitação
  (`:441-446`); é depois da revelação, mas aumenta a superfície. Preferível
  devolver apenas o DTO e deixar o cliente pedir `intro.get`;
- `declineIntroduction` permite que **qualquer** parte recuse, incluindo quem
  enviou o pedido (`:437-503`). Não revela contacto, mas a semântica devia ser
  “destinatário recusa; requerente cancela”;
- `contactForIntroduction` não verifica `status === "ACCEPTED"`, apenas os
  timestamps (`:125-156`). A constraint SQL só garante termos, não estado
  (`migration.sql:231-236`). Um estado manipulado/legacy com
  `contactRevealedAt` poderia revelar;
- `getIntroduction` devolve `message` a ambas as partes antes da aceitação.

### 1.3 Contrato de UI: contacto no payload antes da revelação

Este é o ponto mais grave da UI:

- `src/features/deals/types.ts:101-106` — `IntroRequestTarget` inclui
  `contact: ContactDetails`;
- `:108-123` — `Introduction` inclui `contact: ContactDetails` obrigatório;
  o comentário diz explicitamente “Contact details stay in the payload but only
  render once revealed”;
- `src/features/deals/components/introductions-view.tsx:89-117` — ao pedir uma
  introdução, cria o objeto local com `contact: requestTarget.contact` e
  `contactRevealedAt: null`;
- `src/features/deals/components/intro-card.tsx:60-62`, `:170-219` — decide
  mostrar ou esconder com base em `contactRevealedAt` e `status`.

Se este contrato for ligado ao servidor sem alterações, o contacto da
contraparte é enviado ao cliente **antes** da aceitação, ficando visível em
React DevTools, estado do browser, logs de rede e cache. A UI esconder não é
autorização (`docs/10-seguranca.md:166`). O servidor já tem o contrato certo:
`intro.list` não inclui contacto; a UI deve ter `contact?: ContactDetails | null`
e só o preencher quando o servidor o enviar em `intro.get`/`deal.get`.

Além disso, `IntroRequestTarget` não precisa de contacto nenhum para o diálogo;
só precisa de `listing` e `organization`. Remover `contact` do target e do tipo
`Introduction` é obrigatório para o fluxo ficar coerente.

O fluxo de aceitar/recusar também é apenas local:
`introductions-view.tsx:45-87` altera `setIntroductions` e mostra um aviso, mas
não chama `intro.accept`/`intro.decline`. A página `/introductions` é uma
demonstração, não um cliente do servidor; não serve para validar autorização,
persistência ou revelação de contacto.

### 1.4 `intro.message` — canal de fuga antes da aceitação

- `intro.ts:22-40` — `message` está no `select`;
- `:46-62` — `IntroductionDto` devolve `message`;
- `intro-card.tsx:99-103` — o cartão mostra a mensagem na inbox;
- `intro-request-dialog.tsx:116-140` — o requerente escreve texto livre;
- router `:19-29` — limite 1000 caracteres, sem deteção de contactos.

Se a mensagem é visível antes da aceitação (é, na inbox atual), o requerente
pode escrever “o meu email é …” e o destinatário vê o contacto sem aceitar. Para
a promessa “contactos só depois de ambas as aceitações”, é preciso:

- ocultar `message` até `status === ACCEPTED`; ou
- aplicar deteção/redação de email/telefone antes de mostrar; ou
- proibir contactos na mensagem e moderar.

A opção mais simples para a Fase 1 é mostrar apenas “pedido de introdução” e a
listagem até à aceitação; a mensagem aparece depois.

### 1.5 `deal.get` / `deal.list` / eventos

`src/server/modules/deals/deal.ts`:

- `:360-405` — `toDetail` acrescenta `contact` se a introdução tiver
  `contactRevealedAt` + ambos os termos;
- `:407-438` — `loadDealDetail` filtra por organização quando há
  `organizationId`;
- `:446-456` — `getDealForAdmin` passa `organizationId: null` e devolve
  `contact: null`;
- `:459-486` — `listDeals` devolve `DealSummaryDto`, sem contacto;
- `:152-160` — `DealDetailDto` inclui `contact`, `events` e `reviews`;
- `:387-400` — `events.payload` é devolvido em bruto.

O contacto em `deal.get` é intencional após a aceitação. O risco está em
`events.payload`: `DealEvent` é `Json` livre (`schema.prisma:571-584`) e
`appendDealEvent` não valida o conteúdo (`src/server/modules/deals/events.ts:1-27`).
Hoje os payloads só têm IDs/estados/valores, mas nada impede um futuro evento de
incluir `scope`, `comment` ou contacto. O comentário de `events.ts` diz “nunca
contactos”, mas não há validação em runtime.

### 1.6 Pesquisa, listagens e perfis

A projeção pública continua fechada:

- `src/server/modules/search/types.ts:1-7` — contrato sem contactos/metadata;
- `src/server/modules/search/repository.ts:15-45` — `select` explícito;
- `:58-70` — DTO;
- `:72-102` — hidratação;
- `src/server/modules/search/service.ts:45-52` — caminho híbrido reidrata;
- `src/server/modules/search/vector.ts:95-104` — projeção sem `embedding`,
  contactos ou metadata;
- `src/server/modules/search/search.integration.test.ts:382-419` — regressão.

O que continua aberto é o texto livre:

- `SearchListingItem` inclui `description` e `attributes` em bruto
  (`types.ts:49-68`);
- o detalhe de listagem renderiza esses valores
  (`src/features/listings/components/listing-detail.tsx:218-248`);
- a explicação de matching devolve valores em bruto
  (`src/server/modules/matching/score.ts:252-264`) e a UI mostra-os
  (`discover-matches.tsx:662-667`, `:744-753`).

Quem escrever um email/telefone na descrição ou num atributo de texto expõe-no a
qualquer empresa autenticada, antes de qualquer introdução. A flag não resolve
isto.

### 1.7 Detalhe de listagem e perfil de empresa

`src/features/listings/components/listing-detail.tsx`:

- `:39-64` — `ListingDetailData` não tem contacto nem metadata;
- `:99-103` — CTA para `/matches?listing=...`;
- `:199-208` — CTA móvel;
- `:373-417` — cartão “Contacto protegido”;
- `:292-310` e `:395-407` — `profile.website` renderizado como link.

`src/server/modules/offers/service.ts:337-369`,
`src/server/modules/needs/service.ts:337-369` e
`src/server/modules/companies/service.ts:3-35` não selecionam metadata.

O website é um bypass:

- `organization.ts:67` aceita qualquer string até 200 caracteres;
- `company-profile-form.tsx:254-260` não valida esquema;
- `listing-detail.tsx:292-310` renderiza no `href`.

`mailto:comercial@empresa.pt` ou `tel:+351...` funciona como contacto antes de
qualquer introdução. Além do bypass comercial, deve validar-se `http:`/`https:`
para evitar esquemas perigosos.

### 1.8 Perfil da própria organização

`src/server/api/routers/organization.ts:35-58` devolve `metadata` integral a
qualquer membro, incluindo `viewer`. A página passa-o ao formulário
(`src/app/[locale]/(app)/company/profile/page.tsx:62-65`) e o formulário lê
`contactName`/`contactEmail`/`contactPhone`
(`company-profile-form.tsx:80-88`, `:315-341`). É a própria organização, não a
contraparte, mas:

- um `viewer` vê contactos/fiscal que não pode editar;
- o texto “visível para outras empresas autenticadas”
  (`messages/pt.json:556`; `messages/en.json:556`) contradiz o novo modelo;
- **bug de remoção:** `organization.updateProfile` faz merge
  `{ ...existing, ...metadata }` e `JSON.stringify`
  (`organization.ts:75-89`). O formulário envia `undefined` para limpar
  (`company-profile-form.tsx:136-145`); `JSON.stringify` descarta `undefined`,
  pelo que o contacto antigo permanece. Se a empresa quiser retirar o contacto
  antes de uma intro, continua a ser devolvido.

### 1.9 Emails, logs e admin

Emails:

- só existem emails de autenticação/convite
  (`src/server/auth/index.ts:101-128`, `:156-168`);
- `src/server/platform/email/index.ts:34-36` é o ponto único;
- `sender.ts:131-147` imprime o corpo em dev; em produção omite;
- `:182-186` redige o destinatário em produção.

Não há emails de deals. Se forem adicionados, têm de ir para o email da conta do
membro, nunca para `contactEmail` da contraparte, e não podem incluir
`intro.message` antes da aceitação.

Logs:

- `logger.ts:45-64` redige chaves de contacto/email/phone;
- `:76-89` redige emails/tokens em strings, mas não telefones em texto livre;
- `error-tracking.ts:66-73`, `:149-211` reutiliza a redação;
- `instrumentation.ts:51-70` não regista query string, mas a mensagem do erro
  pode conter contacto;
- `intro.ts:248-254`, `:432-439`, `:491-496` registam apenas IDs/orgs, não
  mensagem/contacto — bom;
- `deal.ts`/`review.ts` não registam contacto; os eventos também não o contêm
  hoje.

Admin:

- `admin.ts:73-76` só tem overview/categories/moderation;
- **não existe `admin.deals.*`** nem UI de admin de deals;
- `deal.markPayment` está em `platformAdminProcedure`
  (`deal.ts` router `:111-127`), apesar do nome estar no namespace `deal`;
- `getDealForAdmin` devolve `contact: null` (`deal.ts:446-456`), bom;
- a allowlist é falha-fechada (`src/server/platform/admin.ts:1-47`;
  `src/server/api/trpc.ts:120-134`), e o layout devolve 404
  (`admin/layout.tsx:20-25`).

### 1.10 Tabela-resumo

| Superfície | Contacto estruturado? | Evidência | Risco |
|---|---|---|---|
| `match.list` flag off | **Sim**, todos os pares | `matching/service.ts:165-168`, `:272-274`, `:319-321` | **Crítico** — legado |
| `match.list` flag on | Não (`null`) | idem | Baixo; UI sem CTA de intro |
| `intro.list` | Não | `intro.ts:259-296` | Baixo; `message` em texto livre |
| `intro.get` | Só após ambos os termos | `intro.ts:125-156`, `:299-326` | Correto |
| `intro.accept` resposta | Sim, após revelação | `intro.ts:441-446` | Médio — superfície extra |
| `deal.get` | Sim, após revelação | `deal.ts:360-405` | Correto; `events.payload` livre |
| `deal.list` | Não | `deal.ts:459-486` | Correto |
| `getDealForAdmin` | Não | `deal.ts:446-456` | Correto |
| UI `/introductions` | **Sim, mock no cliente** | `introductions-view.tsx:89-117`; `types.ts:108-123` | **Crítico** se ligado |
| UI `/deals` | Mock | `deals/[id]/page.tsx:28`, `:54` | **Crítico** — dados fictícios |
| Pesquisa | Não estruturado | `search/types.ts:1-7`; teste `:382-419` | Texto livre |
| Detalhe/listagem | Não estruturado | `listing-detail.tsx:39-64`, `:292-310` | Website/descrição |
| Perfil da própria org | Sim, metadata | `organization.ts:35-58` | Roles + bug de remoção |
| Emails | Não hoje | `auth/index.ts:156-168` | Futuro |
| Logs | Não hoje | `logger.ts:45-89` | Futuro/telefone em texto |
| Admin | Não | `admin.ts:73-76`; `deal.ts:446-456` | Futuro |

---

## 2. Âmbito organizacional e autorização

### 2.1 Base existente

`src/server/api/trpc.ts`:

- `:41-65` — contexto por pedido; `activeOrganizationId` vem da sessão;
- `:51-56` — `member.findFirst` confirma a associação;
- `:98-118` — `enforceOrganization` recusa sem sessão/associação;
- `:120-134` — `enforcePlatformAdmin` valida a allowlist;
- `:139-141` — `organizationProcedure`;
- `:146-151` — `assertRole`.

Propriedades boas: não há `organizationId` de input do cliente; um utilizador
removido da empresa perde acesso mesmo com sessão antiga; admin de plataforma é
separado dos papéis de empresa.

Limitação: `protectedProcedure` só exige sessão. É adequado para leitura de
mercado, mas não para intros/deals. Os novos routers usam
`organizationProcedure`/`platformAdminProcedure`, o que é correto.

### 2.2 Mapa dos novos endpoints

| Endpoint | Guard | Quem | Contacto | Observações |
|---|---|---|---|---|
| `intro.request` | `organizationProcedure` + `assertCanWriteManagedDeals` | owner/admin/member | Não | **Sem match e sem `acceptTerms`** |
| `intro.list` | `organizationProcedure` | qualquer membro | Não | Devolve `message` antes da aceitação |
| `intro.get` | `organizationProcedure` | parte | Só após revelação | Bom |
| `intro.accept` | `organizationProcedure` + write role | cada parte confirma os seus termos | Sim, na resposta | Bom, mas termos implícitos |
| `intro.decline` | `organizationProcedure` + write role | qualquer parte | Não | Requerente também recusa |
| `deal.create` | `organizationProcedure` + write role | parte de intro aceite | Não | Cria já `TERMS_ACCEPTED` |
| `deal.get` | `organizationProcedure` | parte | Sim após revelação | Bom |
| `deal.list` | `organizationProcedure` | parte | Não | Bom |
| `deal.updateMilestone` | `organizationProcedure` + write role | buyer/supplier conforme ação | Não | Bom |
| `deal.markPayment` | `platformAdminProcedure` | admin de plataforma | Não | Nome fora de `admin.deals` |
| `review.create` | `organizationProcedure` + write role | parte | Não | **Permitido em `ACCEPTED`** |

### 2.3 Onde faltam checks

#### `intro.request`

Falta:

1. **Correspondência válida.** O serviço não chama `scorePair` nem verifica um
   par `offer`+`need`; só valida a listagem alvo. Qualquer organização com
   qualquer listagem ativa pode pedir intro a qualquer outra. Isto permite
   varrer o mercado e obter contactos se alguma empresa aceitar, mesmo sem
   match. Adicionar:
   - input com `offerId` **e** `needId` do par calculado, ou
   - validação server-side de que existe um par compatível entre a listagem
     alvo e uma listagem ativa do requerente.
2. **Aceitação explícita dos termos.** O router não tem `acceptTerms` nem
   `termsVersion`; o serviço grava `fromTermsAcceptedAt: now` sem prova. O
   checkbox do diálogo não chega ao servidor. Adicionar `acceptTerms: true` e
   `termsVersion`, validar no servidor e registar.
3. **Duplicados ativos.** A verificação é por direção e não transacional; não há
   índice único parcial. Adicionar constraint/transação para “uma intro ativa
   por par/direção”.
4. **Rate limit por organização/par.** O limite global de escrita
   (`trpc.ts:83-96`) não impede spam de intros.
5. **Estado da listagem após a intro.** `createDeal` não revalida
   `offer.status`/`need.status`; uma listagem arquivada depois da aceitação
   ainda permite criar deal. Decidir e testar.

#### `intro.accept` / `intro.decline`

- `accept` permite a qualquer das partes confirmar os seus termos
  (`intro.ts:380-410`) e exige estado `REQUESTED`/não expirado, com
  `updateMany` otimista (`:401-430`) — bom.
- `accept` não exige `acceptTerms`; o timestamp da parte é gravado
  automaticamente. Adicionar checkbox/versão no servidor.
- `decline` permite ao requerente recusar o próprio pedido
  (`:437-503`); separar `cancel` de `decline`.
- `decline` não verifica `expiresAt`; um pedido expirado pode ficar
  `DECLINED` em vez de `EXPIRED`. Baixo impacto, mas inconsistente.

#### `deal.create`

- Só parte de intro aceite (`deal.ts:518-543`), bom.
- Deriva buyer/supplier do tipo de listagem (`:545-573`), bom.
- Valida EUR, montante, milestones e comissão (`:575-629`), bom.
- **Não há aceitação bilateral do deal.** Qualquer parte cria e o estado fica
  `TERMS_ACCEPTED` (`:631-680`); a contraparte nunca aceita valor/âmbito. O
  evento `TERMS_ACCEPTED` reutiliza os timestamps da intro (`:671-680`), não os
  termos do deal. Adicionar `DRAFT` + `deal.acceptTerms` ou um aceite explícito
  da contraparte antes de `TERMS_ACCEPTED`.
- `Deal.introductionId @unique` (`schema.prisma:523-526`): um deal por intro.
  Se cancelar, não há retry; decidir.

#### `deal.updateMilestone`

- Filtra por parte (`deal.ts:715-760`), valida papel (`:824-832`) e transições
  (`:834-842`) — bom.
- `dispute` pode ser aberto por qualquer parte (`requiredRole = null`,
  `:818-821`), o que é aceitável, mas deve ser auditado.
- `accept` marca o deal `ACCEPTED` quando todos os milestones estão aceites
  (`:800-817`); é isso que permite a review antes do pagamento.

#### `deal.markPayment`

- Está em `platformAdminProcedure` (`routers/deal.ts:111-127`), pelo que
  supplier/buyer não conseguem marcar `received`/`released`. Bom.
- Não há `admin.deals.markPayment`; o endpoint chama-se `deal.markPayment`, o
  que contradiz `docs/23-deals-fase-1.md:99-103` e a UI/admin esperada.
- Não há `admin.deals.list`; um admin não consegue listar deals para marcar
  pagamentos, só conhecer IDs. Falta a superficie de admin.
- `markDealPayment` devolve `getDealForAdmin` com `contact: null`, bom
  (`deal.ts:446-456`).

#### `review.create`

- Filtra por parte (`review.ts:67-85`), verifica duplicado (`:101-116`) e
  deriva a contraparte (`:118-122`) — bom.
- **`canReviewDeal` permite `ACCEPTED` e `COMPLETED`** (`state.ts:94-96`), e o
  teste cria reviews em `ACCEPTED` antes de libertar pagamentos
  (`deals.integration.test.ts:532-568`). Se a regra é “após conclusão”, mudar
  para `COMPLETED` e ajustar o teste.
- `publishedAt` tem default `now()` (`schema.prisma:599`), pelo que a review é
  marcada como publicada imediatamente. Se a publicação for bilateral,
  adicionar `published`/`publishedAt` explícito.

### 2.4 Regra de projeção de contacto

Manter uma única função de decisão no servidor (já existe parcialmente em
`contactForIntroduction`/`toDetail`) e usá-la em todas as projeções:

- `match.list`: só contacto se a flag estiver off (legado); com flag on,
  `null` e estado de intro;
- `intro.get`: contacto se `contactRevealedAt` + ambos os termos + estado
  aceite;
- `intro.list`: nunca contacto, só `contactRevealed` booleano;
- `deal.get`: contacto se a intro permitir;
- `deal.list`/`admin.deals.list`: nunca contacto;
- `review`/`event`: nunca contacto;
- a UI nunca recebe contacto antes de o servidor o projetar.

---

## 3. Riscos da flag `MANAGED_DEALS_ENABLED`

### 3.1 Configuração

`src/server/modules/deals/config.ts`:

- lê `process.env.MANAGED_DEALS_ENABLED` por chamada, default `false`;
- não tem `import "server-only"`;
- não está em `src/env.ts:23-45` nem em `.env.example:75-84`;
- não é validada no arranque (`src/instrumentation.ts:31-40`).

Riscos:

- um typo desliga a proteção silenciosamente (default false = contacto
  direto);
- `config.ts` pode ser importado por um Client Component no futuro; adicionar
  `server-only`;
- não há documentação operacional da flag no runbook;
- testes que mutam `process.env` (`deals.integration.test.ts:294-322`) são
  frágeis se outros testes correrem em paralelo; o config de integração
  serializa ficheiros, mas a flag idealmente é injetada.

### 3.2 A flag só cobre `match.list`

`listMatches` é o único consumidor
(`src/server/modules/matching/service.ts:165-168`). `introRouter`, `dealRouter`
e `reviewRouter` estão sempre registados (`src/server/api/root.ts:15-28`), e as
páginas `/introductions` e `/deals` não verificam a flag. Consequências:

- com a flag off, o fluxo de deals continua a funcionar, mas o contacto
  direto também; há dois caminhos concorrentes;
- com a flag on, `/matches` perde contacto mas não ganha CTA de intro; a única
  UI de intro é mock;
- desligar a flag depois do lançamento reabre contactos de todos os pares,
  incluindo intros pendentes/recusadas. É um fail-open.

Recomendação: separar `MANAGED_DEALS_ENABLED` (UI/fluxo) de
`CONTACT_GATING_ENFORCED` (projeção), ou tornar o gate “sticky” quando existir
qualquer `Introduction`. A flag de deals pode desligar novos pedidos/deal room,
mas não deve reabrir contactos já aceites/recusados.

### 3.3 Cache

- `src/lib/trpc/react.tsx:13-18` — `staleTime: 30_000`;
- `src/app/[locale]/layout.tsx:68` — provider persistente;
- `sign-out-button.tsx:14-19` — não limpa o cache;
- `src/app/[locale]/(app)/layout.tsx:25` — `instant = false`, mas não há
  `Cache-Control: no-store` nas páginas de deals nem em `/api/trpc`;
- `next.config.ts:13-14` — `cacheComponents`/`partialPrefetching`.

Cenários:

- A termina sessão e B entra no mesmo separador; queries `match.list`,
  `intro.list` ou `deal.get` com a mesma key podem mostrar dados de A durante
  30 s;
- uma intro aceite no servidor não invalida `match.list`/`intro.list` no
  cliente; a UI mock não usa queries, mas quando ligada precisa de
  `invalidateQueries`;
- uma flag desligada com cache quente pode continuar a mostrar contacto até ao
  refetch.

Mitigações: `queryClient.clear()` no sign-out/mudança de organização; incluir
`userId`/`activeOrganizationId` nas keys; invalidar após aceitar/recusar/criar
deal; `Cache-Control: no-store` para dados autenticados; não usar
`unstable_cache` para dados dependentes de aceitação.

### 3.4 Componentes cliente

- `src/features/deals/types.ts:108-123` — contacto obrigatório no tipo;
- `introductions-view.tsx:89-117` — contacto guardado antes da revelação;
- `intro-card.tsx:60-62` — render condicional.
- A flag não deve ser lida no cliente; a decisão tem de vir no payload. Mesmo
  assim, o payload atual da UI mock contém contacto; ao ligar ao servidor,
  remover o campo até `intro.get`.
- `company-profile-form.tsx` recebe metadata da própria org; não é
  contraparte, mas roles e remoção precisam de correção.

### 3.5 Pesquisa e indexação

- `repository.ts:108-111` — FTS só usa `title`/`description`;
- `offers/service.ts:136-145` — embeddings recebem título/descrição/categoria/
  atributos, não metadata;
- `embeddings/text.ts:89-125` — redige email/IBAN/NIF/telefone **para o
  embedding**;
- o valor em bruto continua na BD e é devolvido ao cliente; não confundir
  embedding redigido com listagem redigida;
- não indexar `intro.message`, `deal.scope`, `review.comment` sem política de
  PII; se um dia forem pesquisáveis, excluir contactos.

A flag não exige reindexação enquanto só afetar `match.list`. Se o gate mudar
campos de pesquisa, reindexar e testar.

### 3.6 Emails

- não há emails de deals;
- quando existirem, verificar a flag no call site de envio;
- destinatário = email da conta do membro, não `contactEmail`;
- corpo sem contacto antes da revelação e sem `intro.message` em claro;
- `replyTo` da plataforma, não do requerente;
- envio assíncrono pode ocorrer depois de a flag mudar; decidir o conteúdo no
  momento do envio;
- em produção o destinatário é redigido (`sender.ts:182-186`); em dev o corpo
  é impresso (`:131-147`).

### 3.7 Admin

- allowlist falha-fechada (`platform/admin.ts:1-47`);
- layout `/admin` 404 (`admin/layout.tsx:20-25`);
- não existe `admin.deals.*`; `deal.markPayment` é admin-only mas está no
  namespace errado para a UI/docs;
- se for adicionado `admin.deals.list/get`, não devolver contacto por omissão;
  uma revelação deve ser ação auditada com `reason`;
- um admin vê todos os tenants; a allowlist é só email, sem MFA/role na BD.

### 3.8 Dados, retenção e legal

- contacto é dado pessoal; a revelação deve ser auditada
  (`contactRevealedAt`, evento) sem guardar o valor;
- `DealEvent.payload` é `Json` livre; validar com schema fechado;
- a comissão precisa de termos/versão/datas/valor/prova; `docs/22:128-152`;
- a eliminação em cascata apaga a prova; ver secção 6;
- o export RGPD (`src/app/api/account/export/route.ts`) não inclui metadata nem
  intros/deals; alinhar.

---

## 4. Pontos de integração e correções recomendadas

### 4.1 Correções mínimas antes de ligar a UI

| Prioridade | Ficheiro | Correção |
|---|---|---|
| P0 | `src/features/deals/types.ts` | Remover `contact` de `IntroRequestTarget`; tornar `Introduction.contact` opcional/`null` e só preencher com `intro.get` |
| P0 | `src/features/deals/components/introductions-view.tsx` | Não guardar `requestTarget.contact`; ligar a `intro.request`/`intro.accept`/`intro.decline`/`intro.list` |
| P0 | `src/app/[locale]/(app)/introductions/page.tsx` | Substituir mock por `createCaller().intro.list()` e `organization.profile()`; exigir organização ativa |
| P0 | `src/app/[locale]/(app)/deals/[id]/page.tsx` | Substituir `getMockDeal` por `createCaller().deal.get()`; guard de parte e organização |
| P0 | `src/features/deals/mock-data.ts` | Remover do bundle de produção (ou gate `DEMO_MODE`) |
| P0 | `src/server/api/routers/intro.ts` | Adicionar `acceptTerms`/`termsVersion`; validar no servidor |
| P0 | `src/server/modules/deals/intro.ts` | Exigir match válido; validar termos; ocultar/redigir `message` antes da aceitação; unique ativa |
| P0 | `src/server/modules/deals/state.ts` | Review só em `COMPLETED` (ou decisão explícita) |
| P0 | `src/server/modules/deals/deal.ts` | Aceitação bilateral do deal antes de `TERMS_ACCEPTED` |
| P1 | `src/server/modules/deals/config.ts` | `server-only`, entrada em `env.ts`/`.env.example`, default seguro |
| P1 | `src/server/api/routers/deal.ts` + `admin.ts` | Mover/duplicar `markPayment` para `admin.deals.markPayment`; adicionar `admin.deals.list` |
| P1 | `prisma/schema.prisma` + migração | `onDelete` restritivo/snapshots; índice único ativo; constraints de estado |
| P1 | `src/features/deals/components/intro-card.tsx` | Não receber contacto antes da revelação; mostrar CTA “pedir intro” quando não revelado |
| P1 | `src/server/modules/matching/service.ts` | Selecionar metadata só quando `exposeContacts`; devolver estado de intro para a UI |
| P1 | `src/features/matching/components/discover-matches.tsx` | CTA de introdução quando `contact` é `null`; invalidar queries |
| P1 | `src/server/api/trpc.ts` | Helpers de role/flag; não criar procedure alternativa |
| P2 | `src/proxy.ts` | Adicionar `introductions`/`deals` a `PROTECTED_SEGMENTS` (`:12-28`) |
| P2 | `messages/pt.json`, `messages/en.json` | Atualizar copy de contacto/intro (ver 6.6) |

### 4.2 Ordem de implementação

1. Corrigir o contrato de UI e remover contacto do estado mock.
2. Adicionar `acceptTerms`/versão e validação de match no servidor.
3. Ocultar/redigir `message` antes da aceitação.
4. Ligar páginas a tRPC, com guards de sessão + organização + parte.
5. Adicionar admin de deals (`list`/`markPayment`) e remover a ambiguidade de
   namespace.
6. Resolver cascatas/retenção antes de produção.
7. Só depois ligar a flag; rollback não pode reabrir contactos.

### 4.3 Regras por endpoint

| Endpoint | Regra |
|---|---|
| `intro.request` | org + owner/admin/member; match válido; `acceptTerms`; sem contacto na resposta |
| `intro.accept` | parte confirma os seus termos; `acceptTerms`; estado `REQUESTED`; expiração; transação |
| `intro.decline` | destinatário; `REQUESTED`; expiração; opcional `cancel` do requerente |
| `intro.get` | parte; contacto só após ambos os termos + estado aceite |
| `intro.list` | parte; sem contacto; `message` só após aceitação |
| `deal.create` | parte de intro aceite; termos bilaterais; snapshot de comissão |
| `deal.get` | parte; contacto só se a intro permitir |
| `deal.list` | parte; sem contacto |
| `deal.updateMilestone` | parte + papel + transição |
| `admin.deals.markPayment` | platform admin; auditado; sem contacto |
| `review.create` | parte + `COMPLETED`; uma por lado; sem contacto/PII |
| `match.list` | org; contacto só no modo legado; nunca `metadata` |

### 4.4 O que não fazer

- Não enviar `contact` em `intro.list`, `deal.list` ou `admin.deals.list`.
- Não confiar em `contactRevealedAt` no cliente para esconder contacto.
- Não aceitar `toOrganizationId`/`fromOrganizationId`/`buyerOrganizationId`/
  `supplierOrganizationId` do cliente.
- Não usar `Match.id` como FK (não é persistido; `service.ts:296`).
- Não guardar contacto em `DealEvent.payload`, logs, emails ou reviews.
- Não usar `protectedProcedure` para intros/deals.
- Não deixar `review.create` em `ACCEPTED` se a regra é “após conclusão”.
- Não usar `onDelete: Cascade` da organização/listagem para deals/faturas.

---

## 5. Matriz de testes

### 5.1 Estado atual dos testes

- `src/server/modules/deals/deals.integration.test.ts` — cobre revelação após
  aceitação, listas sem contacto, terceiros, viewer, pagamentos admin, review,
  eventos sem contacto e flag.
- `src/server/modules/deals/state.test.ts` — máquinas de estado; **fixa**
  `canReviewDeal("ACCEPTED") === true` (`:63-70`).
- `src/server/modules/deals/config.test.ts` — parsing da flag.
- `src/server/modules/matching/service.integration.test.ts` — contacto legado;
  não cobre a flag on.
- `e2e/contacts.spec.ts:80-229` — contacto direto; falha com a flag on.
- Não há testes da UI de deals (é mock), de `intro.message`, de termos
  explícitos, de match obrigatório, de cache cross-user, nem de cascatas.

### 5.2 Autorização e isolamento

| ID | Cenário | Esperado |
|---|---|---|
| A1 | Sem sessão: `intro.list`, `deal.get` | `UNAUTHORIZED` |
| A2 | Sessão sem organização ativa | `FORBIDDEN` |
| A3 | Org C (não parte) `intro.get`/`deal.get`/`review.create` | `NOT_FOUND` |
| A4 | `viewer` pede/aceita/recusa/move milestone | `FORBIDDEN` |
| A5 | Membro de A tenta IDs de B | `NOT_FOUND`/`FORBIDDEN` |
| A6 | Admin de plataforma não membro: `deal.markPayment` vs `deal.get` | Payment OK; `deal.get` negado |
| A7 | `ADMIN_EMAILS` vazio | `FORBIDDEN`/404 |
| A8 | `match.list` com `offerId` de outra org | Lista vazia |
| A9 | `search`/`offer.byId`/`need.byId`/`company.bySlug` | Sem contacto/metadata |
| A10 | `deal.updateMilestone` de outro deal | `NOT_FOUND` |

### 5.3 Contacto antes/depois da aceitação

| ID | Cenário | Esperado |
|---|---|---|
| B1 | Flag off (legado) | Contacto direto em `match.list` |
| B2 | Flag on, sem intro | `contact: null`; payload sem email/phone |
| B3 | A pediu, B não aceitou | `null` nos dois lados; `intro.list` sem contacto |
| B4 | A aceitou termos, B aceita | Contacto nos dois lados; `contactRevealedAt`; evento sem contacto |
| B5 | B aceita após `expiresAt` | `CONFLICT`/`EXPIRED`; sem contacto |
| B6 | B recusa | `DECLINED`; sem contacto; sem deal |
| B7 | Pedido duplicado ativo | `CONFLICT`; uma única intro |
| B8 | Pedido sobre própria listagem | `BAD_REQUEST` |
| B9 | Listagem inexistente/inativa | `NOT_FOUND`/`BAD_REQUEST` |
| B10 | Pedido sem match válido | `BAD_REQUEST` (gap atual) |
| B11 | `intro.message` com email/phone | Não visível antes da aceitação |
| B12 | `intro.list`/`deal.list`/admin list | Sem contacto |
| B13 | `intro.get` de terceiro | `NOT_FOUND` |
| B14 | Intro aceite + listagem arquivada | Decisão documentada; sem novos pedidos |
| B15 | Flag desligada após intros | Contacto continua gated (fail closed) |
| B16 | Review antes de `COMPLETED` | `CONFLICT` (gap atual) |

### 5.4 Introdução recusada/expirada

| ID | Cenário | Esperado |
|---|---|---|
| C1 | Recusada | `declined`; sem contacto; `deal.create` rejeitado |
| C2 | Expirada sem aceitação | `expired`; sem contacto |
| C3 | Um lado aceitou e expirou | Não revela; `expired` |
| C4 | Re-pedido após recusa/expiração | Permitido após cooldown; sem duplicar ativo |
| C5 | `intro.get` de expirada | Estado/datas; sem contacto |
| C6 | `match.list` após expiração | `contact: null` |

### 5.5 Pagamentos e admin

| ID | Cenário | Esperado |
|---|---|---|
| D1 | Supplier/buyer tentam `deal.markPayment` | `FORBIDDEN` |
| D2 | Não-admin chama `admin.deals.markPayment` | `FORBIDDEN` |
| D3 | Admin marca `received`/`released` | Transição + `DealEvent`; idempotente |
| D4 | Milestone de outro deal | `NOT_FOUND` |
| D5 | Pagamento antes de termos | `BAD_REQUEST` |
| D6 | Admin não parte marca pagamento | Permitido; sem contacto |
| D7 | Fatura de comissão | Só admin; snapshot; valor correto |
| D8 | Evento de pagamento | Sem contacto/PII |
| D9 | `deal.markPayment` vs `admin.deals.markPayment` | Uma única via documentada |

### 5.6 Review

| ID | Cenário | Esperado |
|---|---|---|
| E1 | Review antes de `COMPLETED` | `CONFLICT` (mudar estado/teste) |
| E2 | Buyer/supplier após `COMPLETED` | Sucesso |
| E3 | Duplicado do mesmo lado | `CONFLICT` |
| E4 | Não-parte | `NOT_FOUND` |
| E5 | `rating` 0/6 | `BAD_REQUEST` |
| E6 | Deal cancelado/disputado | `BAD_REQUEST` |
| E7 | `comment` com contacto | Redigido/moderado; não em emails/logs |

### 5.7 Cache, emails e logs

| ID | Cenário | Esperado |
|---|---|---|
| F1 | Aceitar intro | `match.list`/`intro.list`/`intro.get` invalidados |
| F2 | Recusar/expirar | Sem contacto em cache |
| F3 | Sign-out e login de outro utilizador | Cache limpo; sem dados de A |
| F4 | Mudança de organização | Keys por org ou cache limpo |
| F5 | `/api/trpc` e páginas de deals | `Cache-Control: no-store` |
| F6 | Email de intro/deal | Sem contacto; conta do membro; reply-to plataforma |
| F7 | Log de produção | Destinatário redigido; sem contacto no corpo |
| F8 | Telefone em texto livre no logger | Redigido (gap atual) |
| F9 | `DealEvent.payload` | Schema fechado; sem contacto |
| F10 | Flag alterada com cache quente | Sem payload antigo |

### 5.8 Migração/compatibilidade

| ID | Cenário | Esperado |
|---|---|---|
| G1 | Base existente com flag off | Funciona; migração aditiva |
| G2 | `deals.integration.test.ts` | Passa; atualizar reviews para `COMPLETED` |
| G3 | Eliminação de org com deal | Bloqueada/anonimizada; auditoria preservada |
| G4 | Eliminação/arquivo de listagem | Deal mantém snapshot |
| G5 | `Introduction` com 0/2 listagens | Constraint impede |
| G6 | Duas intros ativas no mesmo par | Constraint impede |
| G7 | Valores monetários | `Decimal` com precisão fixa |
| G8 | Rollback da app | Tabelas ficam; contactos não reabrem |

---

## 6. Migração e compatibilidade

### 6.1 Estado do schema

O schema já tem:

- `Introduction` (`schema.prisma:494-521`);
- `Deal` (`:523-551`);
- `Milestone` (`:553-569`);
- `DealEvent` (`:571-585`);
- `Review` (`:587-608`);
- `CommissionInvoice` (`:610-625`);
- enums e `@@map` (`:431-492`).

A migração é aditiva e inclui constraints úteis
(`migration.sql:216-268`):

- exatamente uma listagem por intro (`:223-225`);
- partes distintas (`:227-229`, `:238-240`);
- contacto só depois dos dois termos (`:231-236`);
- montantes positivos (`:242-256`);
- rating 1–5 (`:258-260`).

### 6.2 Problemas estruturais

1. **Cascatas.** `Introduction.offer/need/from/to` e
   `Deal.buyer/supplier/introduction` usam `Cascade`
   (`schema.prisma:494-550`); `DealEvent`/`Review`/`CommissionInvoice` usam
   `Cascade` para o deal (`:571-624`). Apagar organização/listagem apaga
   histórico. Para comissão/auditoria, usar `Restrict`/`SetNull` + snapshots,
   ou bloquear a eliminação com deals/faturas ativos. Atualizar
   `releaseOrganizations` (`auth/index.ts:34-78`) e testar `deleteUser`.
2. **Sem unique de intro ativa.** `intro.ts:205-230` só faz `findFirst` por
   direção; o schema só tem índices não únicos (`schema.prisma:515-519`).
   Adicionar índice único parcial (`WHERE status IN ('REQUESTED','ACCEPTED')`)
   por par/direção, ou uma `activeKey`.
3. **`Introduction` só identifica uma listagem.** `offerId`/`needId` são
   opcionais e a constraint exige exatamente um (`:496-499`;
   `migration.sql:223-225`). Não há o par `offer`+`need`; o contacto é
   org-level. Decidir:
   - org-level: uma intro revela o contacto para todos os pares com a mesma
     org;
   - pair-level: guardar ambos os IDs (ou `matchKey`) e snapshots.
   A opção pair-level é mais fiel à comissão por oportunidade
   (`docs/22:128-152`).
4. **`Deal.introductionId @unique`.** Um deal por intro; se cancelar, não há
   retry (`schema.prisma:523-526`). Decidir se reabre a intro ou se permite
   novo deal com histórico.
5. **`Deal` nasce `TERMS_ACCEPTED`.** `deal.ts:631-680` cria logo nesse estado;
   não há aceitação da contraparte. O `DRAFT` do enum não é usado. Adicionar
   `deal.acceptTerms` ou um fluxo de proposta/aceitação.
6. **Review em `ACCEPTED`.** `state.ts:94-96`; `publishedAt` default now
   (`schema.prisma:599`). Se a regra é “após conclusão”, restringir.
7. **Comissão sobre valor total, não pago.** `deal.ts:648-650` calcula no
   create; `:1037` fatura `deal.commissionAmount`; não recalcula por
   milestone/refund. `docs/22:70-75` diz “sobre o valor efetivamente pago”.
   Ajustar ou documentar a simplificação da Fase 1.
8. **`DealEvent.payload` sem schema.** `schema.prisma:571-584`;
   `events.ts:1-27`. Adicionar validação/whitelist para impedir contacto,
   mensagens e comments.
9. **Datas/estados.** `Deal` tem `acceptedAt`/`completedAt`
   (`schema.prisma:538-539`), mas `acceptedAt` é definido quando os milestones
   são aceites (`deal.ts:861`), não quando os termos são aceites; a UI pode
   interpretar mal. Rever semântica.
10. **IDs.** Os modelos novos usam `cuid()` (`schema.prisma:495`, `:524`);
    os existentes usam `uuid()` (`:231`, `:269`, `:300`). As FKs são `String`,
    mas a convenção fica mista; escolher uma.

### 6.3 `Match` e `Offer`/`Need`

- `Match` continua a não ser persistido (`matching/service.ts:155-162`;
  `docs/08:161-167`) e o `id` é `offerId:needId` (`service.ts:296`).
  **Não usar `Match.id` como FK** de intro/deal.
- `Offer`/`Need` têm `introductions` (`schema.prisma:247`, `:288`) e os
  `onDelete: Cascade` das relações de organização (`:233`, `:271`).
- Arquivar listagens (`offers/service.ts:229-263`, `needs/service.ts:229-263`)
  é preferível a apagar; testar deal com listagem arquivada.
- A introdução não guarda título/categoria/org snapshot; se a listagem mudar
  ou for apagada, o deal room perde contexto. Adicionar snapshots.

### 6.4 UI e tipos

O servidor e a UI usam modelos diferentes:

- servidor: enums `REQUESTED`/`ACCEPTED`, DTO `myRole`, datas `Date`, sem
  `documents`;
- UI: `requested`/`accepted`, `viewerRole`, datas ISO, `documents`,
  `commissionPolicy`, `payment` (`src/features/deals/types.ts:10-59`,
  `:197-221`).

É preciso um adaptador/presenter. O `types.ts` diz que “o tRPC produzirá estes
objetos” (`:1-8`), mas isso ainda não existe. Até lá, a UI mock não é um
contrato válido e não deve ser ligada sem mapping.

Além disso:

- `Introduction.contact` obrigatório (`types.ts:122-123`) tem de passar a
  opcional;
- `IntroRequestTarget.contact` (`:101-106`) deve desaparecer;
- `DealDetail` da UI tem `documents`/`payment` que o servidor não devolve
  (`deal.ts` `DealDetailDto:152-160`); decidir se são mock-only ou adicionar ao
  servidor.

### 6.5 Testes e documentação contraditórios

- `e2e/contacts.spec.ts:80-229` — assume contacto direto; com flag on falha.
- `src/server/modules/matching/service.integration.test.ts:144-197` — idem.
- `src/server/modules/matching/service.integration.test.ts` não cobre flag on.
- `deals.integration.test.ts` fixa review em `ACCEPTED`
  (`:532-568`); alinhar com a regra.
- `state.test.ts:63-70` fixa `canReviewDeal("ACCEPTED")`.
- `docs/05-funcionalidades.md:206` — diz que o unlock foi removido.
- `docs/07-api.md:59`, `:242`, `:289-310` — contacto direto.
- `docs/08-matching.md:177-200` — contacto direto.
- `docs/10-seguranca.md:157-177` — regra atual.
- `docs/22-modelo-comissao.md:30-37` — contacto direto incompatível.
- `docs/23-deals-fase-1.md:99-103` — API `admin.deals.markPayment`; a
  implementação usa `deal.markPayment`.
- Mensagens atuais:
  - `messages/pt.json:65` — contacto partilhado em correspondências;
  - `:495-506` — “contacta diretamente”/contacto protegido;
  - `:556` — “visíveis para outras empresas autenticadas”;
  - `:1083`, `:1150`, `:1207` — política/termos/FAQ de contacto direto;
  - equivalentes em `messages/en.json:65`, `:495-506`, `:556`, `:1083`,
    `:1150`, `:1207`.

Sem atualizar isto, a flag cria contradição entre produto, termos e
implementação. A alteração de mensagens está fora do ownership desta auditoria.

### 6.6 Deploy e rollback

1. Migração aditiva; deploy.
2. Código de projeção + flag default false; comportamento legado.
3. Corrigir UI/termos/match; testes.
4. Staging com flag true; matriz da secção 5.
5. Produção com flag true; monitorizar.
6. Rollback: desligar novos pedidos/UI, manter gating de contactos já
   aceites; nunca voltar a `match.list` direto.

A migração removeu a antiga feature de unlock
(`prisma/migrations/20261123120000_remove_contact_unlock/migration.sql:1-6`).
Não reintroduzir `match_access`/quotas antigas; a fonte de verdade é
`Introduction`.

---

## 7. Blockers e decisões abertas

### 7.1 Blockers (P0)

1. **UI mock em produção.** `/introductions` e `/deals/[id]` mostram dados
   fictícios, com contactos no payload, sem gate de organização/flag. Não
   lançar.
2. **Contacto no contrato de UI antes da revelação.** `Introduction.contact` e
   `IntroRequestTarget.contact` violam o modelo; remover antes de ligar.
3. **`intro.request` sem match e sem termos.** Permite contact farming e não
   prova a aceitação; adicionar validação e `acceptTerms`/versão.
4. **`intro.message` antes da aceitação.** Ocultar/redigir.
5. **Flag fail-open.** Desligar `MANAGED_DEALS_ENABLED` reabre contactos;
   separar flags ou tornar o gate sticky.
6. **Review antes de `COMPLETED`.** Corrigir `canReviewDeal`/teste.
7. **Cascatas apagam deals/faturas/auditoria.** Redesenhar `onDelete` e
   retenção antes da produção.
8. **Cache cross-user.** Limpar query cache no sign-out/mudança de org e
   `no-store` em dados autenticados.

### 7.2 Blockers (P1)

9. **Sem unique de intro ativa.** Corrida e duplicação de deals.
10. **Deal sem aceitação bilateral.** `TERMS_ACCEPTED` unilateral.
11. **`admin.deals.*` ausente.** `deal.markPayment` admin-only mas namespace
    errado; falta admin list/UI.
12. **Metadata não removível.** Corrigir merge com `undefined`.
13. **Website como bypass.** Validar `http(s)` e decidir se é contacto
    permitido.
14. **Comissão sobre valor total.** Alinhar com “valor efetivamente pago” ou
    documentar.
15. **Testes/i18n/docs contraditórios.** Atualizar fora desta auditoria.

### 7.3 Decisões de produto

- Contacto por organização ou por par de listagens?
- `intro.message` visível antes da aceitação? Se sim, como evitar contacto?
- Quem vê o contacto: qualquer membro, só owner/admin, ou só quem pediu?
- O website é informação pública (bypass aceite) ou é limitado?
- Reviews públicas imediatamente ou após ambas as partes?
- Admin pode ver contacto? Com que auditoria/motivo?
- O que acontece a intros/deals quando a listagem é arquivada/eliminada?
- Qual o retry após deal cancelado?
- Qual a retenção de deals/faturas vs direito ao apagamento?

---

## 8. Referências principais

- `docs/22-modelo-comissao.md` — modelo comercial, contacto, não-circunvenção.
- `docs/23-deals-fase-1.md` — especificação da Fase 1.
- `docs/08-matching.md`, `docs/10-seguranca.md` — matching e contactos.
- `prisma/schema.prisma` — `Organization` (`:91-118`), `Offer` (`:230-260`),
  `Need` (`:268-297`), `Match` (`:299-...`), deals (`:423-625`).
- `prisma/migrations/20261207214145_add_managed_deals/migration.sql`.
- `src/server/modules/deals/**` — intro, deal, review, state, commission,
  events, contacts, config.
- `src/server/api/routers/{intro,deal,review}.ts`.
- `src/server/modules/matching/service.ts`.
- `src/server/api/trpc.ts`.
- `src/features/deals/**` — UI mock, tipos e componentes.
- `src/features/matching/components/discover-matches.tsx`.
- `src/features/listings/components/listing-detail.tsx`.
- `src/server/api/routers/organization.ts`.
- `src/server/platform/logger.ts`, `error-tracking.ts`.
- `e2e/contacts.spec.ts`, `e2e/matches.spec.ts`,
  `src/server/modules/deals/deals.integration.test.ts`.
