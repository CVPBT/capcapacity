# 07 — Contratos da API (tRPC)

> Procedures tipadas, contexto, autorização, erros e paginação. O tRPC é o **único contrato interno** entre a UI e o servidor; não existe REST/OpenAPI no MVP.

---

## 1. Princípios

1. **Tipos de ponta a ponta.** O cliente importa o tipo do `appRouter`; não há geração manual de clientes.
2. **Validação na fronteira.** Todo o input é validado com Zod.
3. **Autorização no servidor.** Nenhuma procedure confia em IDs, papéis ou preços enviados pelo cliente.
4. **Procedures finas.** Regras de negócio vivem nos serviços, não nos routers.
5. **Respostas consistentes.** Erros seguem o catálogo de [§4](#4-erros).

---

## 2. Routers e procedures

```text
src/server/api/
├── trpc.ts        # init, contexto, procedure builders
├── root.ts        # appRouter
├── caller.ts      # caller para Server Components
└── routers/
    ├── category.ts
    ├── company.ts
    ├── offer.ts
    ├── need.ts
    ├── search.ts
    ├── match.ts
    ├── billing.ts
    └── admin.ts
```

**Procedure builders:**

| Builder | Requer | Usa para |
|---|---|---|
| `publicProcedure` | — | catálogo de categorias e outros dados institucionais sem conta |
| `protectedProcedure` | sessão válida | dados do próprio utilizador |
| `organizationProcedure` | sessão + organização ativa + associação | ofertas, necessidades, matching, faturação |
| `adminProcedure` | sessão + papel de administrador da plataforma | catálogo e moderação |

**Contexto:**

```ts
type Context = {
  db: PrismaClient;
  session: { session: Session; user: User } | null;
  headers: Headers;
  locale: Locale; // "pt" | "en"
  activeOrganizationId: string | null;
  membership: { id: string; role: string } | null;
};
```

> `activeOrganizationId` e `membership` são resolvidos no servidor a partir da sessão do Better Auth. O cliente **não** escolhe a organização em cada pedido. O `locale` vem da rota/`Accept-Language` e serve para emails e formatação.

> **Implementado:** `src/server/api/trpc.ts` (contexto e procedures), routers `me`, `organization`, `company`, `category`, `offer`, `need`, `search` e `match`; handler em `/api/trpc/[trpc]` e caller para RSC em `src/server/api/caller.ts`. O matching é calculado sob pedido (`match.list`) e não persiste resultados; o contacto da contraparte é devolvido com cada par, sem desbloqueio nem quota. As leituras do mercado (`offer.listPublic`/`byId`, `need.listPublic`/`byId`, `company.bySlug`, `search.listings`) exigem sessão (`protectedProcedure`) e só devolvem publicações `ACTIVE`. O catálogo de categorias continua público.

---

## 3. Autenticação e organizações

Autenticação e gestão de organizações **não passam por tRPC**: usam diretamente o Better Auth.

| Operação | Onde |
|---|---|
| Registo, login, logout | `authClient.signUp` / `signIn` / `signOut` |
| Verificação de email, recuperação | Better Auth |
| Criar organização, convidar, alterar papéis | `authClient.organization.*` |
| Sessão no servidor | `auth.api.getSession({ headers })` |
| Dados de domínio | Procedures tRPC |

**Porquê:** evita reimplementar fluxos sensíveis e mantém uma única fonte de verdade para identidade e permissões. As procedures de domínio apenas **consomem** a sessão e a associação já validadas.

> Emails geridos pelo Better Auth (verificação, recuperação, convites) são renderizados no **locale do destinatário** (`user.locale` ou locale do convite).

---

## 4. Erros

O servidor lança `TRPCError` com um `code` estável e, quando aplicável, um `data.code` de domínio.

```json
{
  "code": "BAD_REQUEST",
  "message": "Dados inválidos",
  "data": {
    "code": "VALIDATION_FAILED",
    "zodError": {
      "fieldErrors": {
        "monthlyCapacity": ["Deve ser > 0"]
      }
    }
  }
}
```

### 4.1 Catálogo

| `code` tRPC | Quando |
|---|---|
| `BAD_REQUEST` | Input inválido (Zod) ou regra de negócio violada |
| `UNAUTHORIZED` | Sem sessão válida |
| `FORBIDDEN` | Sem papel suficiente |
| `NOT_FOUND` | Inexistente **ou** fora do âmbito do utilizador |
| `CONFLICT` | Email já usado, slug duplicado |
| `TOO_MANY_REQUESTS` | Rate limiting |
| `INTERNAL_SERVER_ERROR` | Erro inesperado |

**Regra:** devolver `NOT_FOUND` em vez de `FORBIDDEN` quando revelar a existência do recurso seria um vazamento.

**i18n:** `message` serve para diagnóstico e não para apresentação. A UI traduz a partir de `code` (ou `data.code`) usando `errors.<code>` ([09 §10](./09-frontend.md#10-i18n-e-formatação)).

---

## 5. Listagens públicas: pesquisa, paginação e filtros

Paginação **por cursor opaco** (offset codificado no servidor), adequada a feeds e resultados de pesquisa. O cursor não é construído pelo cliente.

### 5.1 `search.listings`

```ts
input: {
  kind: "offer" | "need";
  q?: string;                // máx. 120 caracteres
  categoryId?: string;
  cursor?: string;           // opaco; devolvido em nextCursor
  limit?: number;            // 1–50, por omissão 20
  sort?: "relevance" | "recent" | "title" | "capacity";

  // Filtros server-side (todos opcionais)
  location?: string;         // localização exacta do perfil, sem distinção de caixa
  type?: string;             // productionType | storageType | equipmentType
  material?: string;         // elemento de attributes.materials
  minCapacity?: number;      // capacityValue >= minCapacity
  certifications?: string[]; // certificações da empresa (qualquer uma das selecionadas)
  // Nota: os resultados, totais e facetas excluem sempre a organização ativa.
  temperature?: boolean;     // temperatureControlled === true
  availability?: string;     // attributes.availability
}

output: {
  items: SearchListingItem[]; // sem contactos/metadata; só ACTIVE
  nextCursor: string | null;  // null quando não há mais
  total: number;              // ACTIVE que correspondem a q + filtros
  facets: {
    categories: { id: string; name: string; slug: string; count: number }[];
    locations: { value: string; count: number }[];
    types: { value: string; count: number }[];
    materials: { value: string; count: number }[];
    certifications: { value: string; count: number }[];
    availability: { value: string; count: number }[];
    filterSupport: {
      typeKey: "productionType" | "storageType" | "equipmentType" | null;
      temperature: boolean;
      minCapacity: boolean;
    };
  };
}

// SearchListingItem
{
  id: string;
  kind: "offer" | "need";
  title: string;
  description: string | null;
  attributes: Record<string, unknown>;
  publishedAt: Date | null;   // data em que ficou ACTIVE
  createdAt: Date;
  category: { id: string; name: string; slug: string; attributeDefinitions: AttributeDefinition[] };
  organization: { name: string; slug: string; profile: { location: string | null } | null };
}

// AttributeDefinition
{ key: string; name: string; dataType: string; unit: string | null; isRequired: boolean }
```

- `q` é normalizado no servidor (Unicode, acentos, stopwords) e expandido com sinónimos; a pesquisa usa FTS pt-PT + trigram e tolera gralhas.
- `sort` é resolvido no servidor; sem `q`, `relevance` comporta-se como `recent`. `capacity` usa `COALESCE` das chaves numéricas de capacidade/área (`monthlyCapacity`, `availableArea`, `capacity`, …), com nulos no fim; é global a todo o catálogo filtrado.
- Todos os filtros são SQL parametrizado sobre `attributes`/`company_profiles`. Um filtro que não exista numa categoria não rebenta: simplesmente não corresponde a essas listagens.
- `publishedAt` é a data de publicação: `createdAt` no backfill das linhas `ACTIVE`, `now()` ao criar/publicar, preservada ao editar, pausar ou arquivar. Ordena “recentes”, alimenta o boost de recência da relevância e o `lastModified` do sitemap.
- `total` aplica `q` + todos os filtros. As facetas são calculadas sobre o catálogo `ACTIVE`. A lista de `categories` é sempre completa, para se poder trocar de categoria; as restantes facetas são limitadas pela categoria selecionada (decisão para manter as opções estáveis enquanto se combinam filtros). `q` e os restantes filtros não reduzem as facetas.
- `filterSupport` descreve os `AttributeDefinition` filtráveis da categoria selecionada (ou do conjunto de categorias quando não há filtro). A UI usa-o para mostrar só os filtros aplicáveis — por exemplo, “temperatura controlada” só aparece em categorias que têm `temperatureControlled`.
- Máximo de 200 resultados alcançáveis por cursor; `nextCursor` para antes desse limite.
- Cursor inválido devolve `BAD_REQUEST`.

### 5.2 Outras listagens

`offer.listPublic`/`need.listPublic` continuam a existir para listagens simples e “semelhantes” no detalhe: `{ categoryId?, cursor?, limit }` → `{ items, nextCursor }`, apenas `ACTIVE`.

- Filtros explícitos no schema Zod.
- Ordenação definida por procedure (não arbitrária pelo cliente).
- Contagens agregadas (`total`) apenas quando a UI precisa (ex.: tabelas administrativas).

---

## 6. Procedures iniciais

> Conjunto de partida; não é contrato definitivo. Todas as procedures de organização validam sessão, associação, papel e propriedade do recurso.

> **Implementado:** `me.get`, `organization.profile`/`updateProfile`, `category.list`/`attributes` e `offer.*`/`need.*` (`create`, `update`, `archive`, `listMine`, `listPublic`, `byId`).

### 6.1 Catálogo público
| Procedure | Tipo | Descrição |
|---|---|---|
| `category.list` | query | Listar categorias |
| `category.attributes` | query | Definições de atributos de uma categoria |
| `company.bySlug` | query | Perfil de uma organização (sessão obrigatória; só ofertas/necessidades `ACTIVE`) |
| `offer.listPublic` | query | Listar ofertas públicas (`ACTIVE`, filtro de categoria + cursor) |
| `offer.byId` | query | Detalhe público de uma oferta (`ACTIVE`) |
| `need.listPublic` | query | Listar necessidades públicas (`ACTIVE`, filtro de categoria + cursor) |
| `need.byId` | query | Detalhe público de uma necessidade (`ACTIVE`) |
| `search.listings` | query | Pesquisa lexical em todo o catálogo `ACTIVE` (`kind`, `q`, `categoryId`, filtros JSONB, `cursor`, `limit`, `sort`); devolve `total` e facetas |

> Nenhuma destas procedures inclui contactos, email, telefone ou `metadata`.

### 6.2 Empresa (perfil de domínio)
| Procedure | Tipo | Descrição |
|---|---|---|
| `organization.profile` | query | Perfil da organização ativa (nome, slug, descrição, website, localização) |
| `organization.updateProfile` | mutation | Editar descrição, website e localização (owner/admin) |

> Criar organização, convidar e gerir membros usam `authClient.organization.*` ([§3](#3-autenticação-e-organizações)).

### 6.3 Ofertas
| Procedure | Tipo | Descrição |
|---|---|---|
| `offer.create` | mutation | Criar oferta |
| `offer.update` | mutation | Atualizar oferta |
| `offer.archive` | mutation | Arquivar oferta |
| `offer.listMine` | query | Ofertas da organização ativa |
| `offer.byIdMine` | query | Detalhe de uma oferta da organização ativa |

### 6.4 Necessidades
| Procedure | Tipo | Descrição |
|---|---|---|
| `need.create` | mutation | Criar necessidade |
| `need.update` | mutation | Atualizar necessidade |
| `need.archive` | mutation | Arquivar necessidade |
| `need.listMine` | query | Necessidades da organização ativa |
| `need.byIdMine` | query | Detalhe de uma necessidade da organização ativa |

### 6.5 Matching
| Procedure | Tipo | Descrição |
|---|---|---|
| `match.filters` | query | Ofertas/necessidades ativas da organização (para filtros) |
| `match.list` | query | Correspondências sob pedido, filtráveis por publicação ou por tipo; inclui o contacto da contraparte. A UI `/matches` pede `{ scope: "all" }` e filtra no cliente por `offerId`/`needId`/`company` para suportar deep links de publicações próprias ou de contraparte |

`match.list` continua a exigir sessão + organização ativa (`organizationProcedure`). Os deep links de `/matches` são parâmetros de apresentação — `listing=offer:{id}`, `listing=need:{id}` (ou `offer`/`need`) e `company={slug}` — e não alteram o contrato da procedure. O detalhe encaminha para `/matches?listing=...` com sessão e para `/sign-in?next=/offers/{id}` (ou `/needs/{id}`) sem sessão; a empresa usa `/matches?company={slug}` ou `/sign-in?next=/companies/{slug}`.

### 6.6 Faturação e administração
| Procedure | Tipo | Descrição |
|---|---|---|
| `billing.status` | query | Plano, limites e créditos |
| `admin.category.create` | mutation | Criar categoria |
| `admin.category.update` | mutation | Editar categoria |
| `admin.attribute.create` | mutation | Criar definição de atributo |

---

## 7. Exemplo: criar oferta

**Router**

```ts
export const offerRouter = router({
  create: organizationProcedure
    .input(createOfferSchema)
    .mutation(({ ctx, input }) =>
      offerService.create({
        organizationId: ctx.activeOrganizationId,
        actorRole: ctx.membership.role,
        input,
      }),
    ),
});
```

**Input (Zod)**

```ts
const createOfferSchema = z.object({
  categoryId: z.string().uuid(),
  title: z.string().min(3).max(120),
  description: z.string().max(5000).optional(),
  attributes: z.record(z.unknown()).default({}),
});
```

**Regras:** `organizationId` vem do contexto (nunca do input); os `attributes` são validados contra as definições da categoria no serviço.

---

## 8. Exemplo: contactos numa correspondência

`match.list` devolve o contacto da contraparte em cada par:

```json
{
  "offerId": "…",
  "needId": "…",
  "counterpart": { "kind": "need", "title": "…" },
  "contact": {
    "name": "Ana Contacto",
    "email": "ana-contacto@example.com",
    "phone": "912345678"
  }
}
```

- O contacto vem de `organization.metadata` da contraparte ([06 §6.2](./06-modelo-de-dados.md#62-regras)).
- Só é incluído para sessões com organização ativa e para pares entre empresas diferentes.
- `contact` é `null` quando a contraparte não publicou contactos.

Detalhe em [10 §9](./10-seguranca.md#9-exposição-de-dados-protegidos-e-contactos) e [08 §10](./08-matching.md#10-acesso-e-contactos).

---

## 9. Server Components vs. Client Components

### 9.1 Server Component

```ts
const caller = await createCaller();
const { items } = await caller.match.list({ limit: 20 });
```

### 9.2 Client Component

```tsx
const { data } = trpc.match.list.useQuery({ scope: "all" });
```

**Regras:**

- O caller de servidor usa o mesmo contexto (sessão/organização) do pedido.
- Após mutações, invalidar queries e/ou `router.refresh()`.
- Não duplicar a mesma área do DOM entre RSC e cliente ([09 §2](./09-frontend.md#2-regra-de-fronteira-rsc-vs-client-components)).

---

## 10. Tipos e "codegen"

- Os tipos do cliente são **inferidos** do `appRouter`.
- Não há ficheiro OpenAPI nem tipos de API escritos à mão.
- O Prisma Client é gerado a partir do schema (`prisma generate`).
- O CI corre `tsc --noEmit` para garantir que a UI e os routers continuam alinhados.

---

## 11. Rate limiting e proteção

- Better Auth aplica rate limiting aos fluxos de autenticação.
- Procedures sensíveis (pesquisa) têm limites adicionais no serviço.
- Respostas `TOO_MANY_REQUESTS` com indicação de retry quando aplicável.
- CSRF: verificação de `Origin` no handler tRPC + cookies `SameSite` ([10 §7](./10-seguranca.md#7-csrf)).

---

## 12. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [06 — Modelo de dados](./06-modelo-de-dados.md)
- [08 — Matching](./08-matching.md) · [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md)
