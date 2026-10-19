# 06 — Modelo de Dados

> Estrutura da base de dados: schema Prisma, tabelas do Better Auth, atributos `JSONB`, índices, integridade e migrações.

---

## 1. Visão geral

Modelo **híbrido**:

- **Colunas relacionais** para dados estáveis, relacionamentos e campos usados em filtros (`id`, `organizationId`, `categoryId`, `status`, timestamps).
- **`JSONB`** para atributos variáveis por categoria (`attributes`).

**Princípios:**

1. PostgreSQL é a fonte de verdade.
2. O schema é declarado em `prisma/schema.prisma`.
3. Tabelas têm um **dono** (módulo); só esse módulo escreve nelas ([03 §5](./03-arquitetura.md#5-regras-de-dependência-entre-módulos)).
4. Todo o recurso de negócio tem `organizationId` para isolamento.
5. Novos atributos **não** implicam novas colunas — usam `attributeDefinitions` + `JSONB`.

### 1.1 Ligações (local / direto / Supabase)

A configuração vive em `prisma.config.ts` (v7) e em variáveis de ambiente:

| Variável | Usada por | Descrição |
|---|---|---|
| `DATABASE_URL` | Aplicação (driver adapter `pg`) | Ligação com pooling (em Supabase: porta 6543, `?pgbouncer=true&sslmode=require`) |
| `DIRECT_URL` | CLI Prisma (migrações e introspeção) | Ligação direta (em Supabase: porta 5432) |

Perfis suportados:

- **Local** — contentor `db` do Docker Compose (host na porta 5433).
- **Direto** — servidor PostgreSQL próprio ou gerido.
- **Supabase** — app via pooler (Supavisor), CLI via ligação direta.

O cliente é gerado para `src/generated/prisma` (não versionado) com o provider `prisma-client` e instanciado de forma preguiçosa em `src/server/db/client.ts`, com o adapter `@prisma/adapter-pg`.

---

## 2. Diagrama de entidades

```mermaid
erDiagram
    user ||--o{ member : "pertence"
    organization ||--o{ member : "tem"
    organization ||--o{ invitation : "convida"
    organization ||--o| company_profiles : "perfil"
    organization ||--o{ offers : "publica"
    organization ||--o{ needs : "publica"
    categories ||--o{ offers : "classifica"
    categories ||--o{ needs : "classifica"
    categories ||--o{ attribute_definitions : "define"
    offers ||--o{ matches : "origem"
    needs ||--o{ matches : "origem"
    matches ||--o{ match_access : "autoriza"

    user {
        string id PK
        string email UK
        boolean emailVerified
        string locale
    }
    organization {
        string id PK
        string name
        string slug UK
    }
    company_profiles {
        string organizationId PK
        string description
    }
    member {
        string id PK
        string organizationId FK
        string userId FK
        string role
    }
    categories {
        string id PK
        string name
        string slug UK
        json translations
    }
    attribute_definitions {
        string id PK
        string categoryId FK
        string key
        string dataType
        json translations
    }
    offers {
        string id PK
        string organizationId FK
        string categoryId FK
        json attributes
        enum status
    }
    needs {
        string id PK
        string organizationId FK
        string categoryId FK
        json attributes
        enum status
    }
    matches {
        string id PK
        string offerId FK
        string needId FK
        decimal compatibilityScore
        decimal coverageScore
        decimal confidenceScore
    }
    match_access {
        string id PK
        string matchId FK
        string organizationId FK
        enum accessType
    }
```

> As tabelas `user`, `session`, `account`, `verification`, `organization`, `member` e `invitation` pertencem ao **Better Auth**. O domínio acrescenta `company_profiles`, `categories`, `attribute_definitions`, `offers`, `needs`, `matches` e `match_access`.

---

## 3. Convenções

| Tópico | Convenção |
|---|---|
| Modelos Prisma | `PascalCase` (`Offer`, `CompanyProfile`) |
| Tabelas na BD | `snake_case` via `@@map` (`offers`, `company_profiles`) |
| Colunas na BD | `camelCase`, seguindo o mapeamento do Prisma e o schema do Better Auth |
| Chaves primárias | `String` com `@default(uuid())` no domínio; IDs do Better Auth são gerados pela lib |
| Timestamps | `DateTime @db.Timestamptz(3)` |
| Estados | `enum` do Prisma (`OfferStatus`, `NeedStatus`, `AccessType`) |
| Apagamento | Preferir estado `ARCHIVED` a `DELETE` físico em entidades principais |
| Nullability | Explícita; evitar `String?` quando o campo é obrigatório |

> **Nota:** usar enums do Prisma dá segurança de tipos; alterar valores exige migração. Para valores que mudam com frequência, usar `String` validada na aplicação.

---

## 4. Modelo de dados

### 4.1 Better Auth (gerido pela biblioteca)

Estas tabelas são criadas/adaptadas a partir do schema do Better Auth. **Não** devem ser alteradas manualmente sem atualizar a configuração e regenerar as migrações.

> **Implementado.** O schema real está em [`prisma/schema.prisma`](../prisma/schema.prisma) (gerado com `auth generate` e ajustado: `@db.Timestamptz(3)`). Esta secção é a descrição de referência; em caso de divergência, prevalece o schema.

```prisma
model User {
  id            String   @id
  name          String
  email         String   @unique
  emailVerified Boolean  @default(false)
  image         String?
  locale        String?  // additional field do Better Auth (ex.: "pt", "en")
  createdAt     DateTime @default(now()) @db.Timestamptz(3)
  updatedAt     DateTime @updatedAt @db.Timestamptz(3)

  sessions      Session[]
  accounts      Account[]
  members       Member[]
  invitations   Invitation[]

  @@unique([email])
  @@map("user")
}

model Session {
  id                   String   @id
  expiresAt            DateTime @db.Timestamptz(3)
  token                String   @unique
  createdAt            DateTime @default(now()) @db.Timestamptz(3)
  updatedAt            DateTime @updatedAt @db.Timestamptz(3)
  ipAddress            String?
  userAgent            String?
  userId               String
  user                 User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  activeOrganizationId String?

  @@index([userId])
  @@map("session")
}

model Account {
  id                    String    @id
  accountId             String
  providerId            String
  userId                String
  user                  User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  accessToken           String?
  refreshToken          String?
  idToken               String?
  accessTokenExpiresAt  DateTime? @db.Timestamptz(3)
  refreshTokenExpiresAt DateTime? @db.Timestamptz(3)
  scope                 String?
  password              String?
  createdAt             DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt             DateTime  @updatedAt @db.Timestamptz(3)

  @@index([userId])
  @@map("account")
}

model Verification {
  id         String   @id
  identifier String
  value      String
  expiresAt  DateTime @db.Timestamptz(3)
  createdAt  DateTime @default(now()) @db.Timestamptz(3)
  updatedAt  DateTime @updatedAt @db.Timestamptz(3)

  @@index([identifier])
  @@map("verification")
}
```

> A palavra-passe (hash) vive em `account.password` para contas de credenciais. O algoritmo é gerido pelo Better Auth; nunca é tratado manualmente.

#### Organizações (plugin)

```prisma
model Organization {
  id          String   @id
  name        String
  slug        String   @unique
  logo        String?
  metadata    String?
  createdAt   DateTime @default(now()) @db.Timestamptz(3)

  members     Member[]
  invitations Invitation[]
  profile     CompanyProfile?
  offers      Offer[]
  needs       Need[]
  matchAccess MatchAccess[]

  @@map("organization")
}

model Member {
  id             String       @id
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  userId         String
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  role           String       @default("member")
  createdAt      DateTime     @default(now()) @db.Timestamptz(3)

  @@index([organizationId])
  @@index([userId])
  @@map("member")
}

model Invitation {
  id             String       @id
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  email          String
  role           String?
  status         String       @default("pending")
  expiresAt      DateTime     @db.Timestamptz(3)
  inviterId      String
  user           User         @relation(fields: [inviterId], references: [id], onDelete: Cascade)
  createdAt      DateTime     @default(now()) @db.Timestamptz(3)

  @@index([organizationId])
  @@index([email])
  @@map("invitation")
}
```

Papéis configurados no Better Auth: `owner`, `admin`, `member`, `viewer`.

### 4.2 Domínio

```prisma
model CompanyProfile {
  organizationId String       @id
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  description    String?
  website        String?
  location       String?
  createdAt      DateTime     @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime     @updatedAt @db.Timestamptz(3)

  @@map("company_profiles")
}

model Category {
  id          String   @id @default(uuid())
  name        String
  slug        String   @unique
  description String?
  translations Json?   @db.JsonB   // Pós-MVP: nomes por locale
  createdAt   DateTime @default(now()) @db.Timestamptz(3)

  offers               Offer[]
  needs                Need[]
  attributeDefinitions AttributeDefinition[]

  @@map("categories")
}

enum AttributeDataType {
  STRING
  NUMBER
  INTEGER
  BOOLEAN
  ARRAY
  OBJECT
  DATE
}

model AttributeDefinition {
  id              String            @id @default(uuid())
  categoryId      String
  category        Category          @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  name            String
  key             String
  dataType        AttributeDataType
  unit            String?
  isRequired      Boolean           @default(false)
  isFilterable    Boolean           @default(false)
  validationRules Json?             @db.JsonB
  translations    Json?             @db.JsonB   // Pós-MVP: rótulos por locale

  @@unique([categoryId, key])
  @@map("attribute_definitions")
}

enum OfferStatus {
  DRAFT
  ACTIVE
  PAUSED
  ARCHIVED
}

model Offer {
  id             String      @id @default(uuid())
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  categoryId     String
  category       Category    @relation(fields: [categoryId], references: [id])
  title          String
  description    String?
  attributes     Json        @default("{}") @db.JsonB
  status         OfferStatus @default(DRAFT)
  createdAt      DateTime    @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime    @updatedAt @db.Timestamptz(3)

  matches        Match[]

  @@index([organizationId])
  @@index([categoryId])
  @@index([status])
  @@map("offers")
}

enum NeedStatus {
  DRAFT
  ACTIVE
  PAUSED
  ARCHIVED
}

model Need {
  id             String      @id @default(uuid())
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  categoryId     String
  category       Category    @relation(fields: [categoryId], references: [id])
  title          String
  description    String?
  attributes     Json        @default("{}") @db.JsonB
  status         NeedStatus  @default(DRAFT)
  createdAt      DateTime    @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime    @updatedAt @db.Timestamptz(3)

  matches        Match[]

  @@index([organizationId])
  @@index([categoryId])
  @@index([status])
  @@map("needs")
}
```

> **Nota de desenho:** `offers` e `needs` são tabelas separadas (não uma tabela com `type`) porque a semântica, os filtros e a evolução de cada uma tendem a divergir. Decisão registada em [03 §12](./03-arquitetura.md#12-decisões-arquiteturais-registadas) (A3) e reconsiderável.

---

## 5. Tabelas — futuras

Estrutura indicativa; nomes e campos finais fixados na migração de cada módulo.

### 5.1 `matches`

```prisma
model Match {
  id                 String   @id @default(uuid())
  offerId            String
  offer              Offer    @relation(fields: [offerId], references: [id], onDelete: Cascade)
  needId             String
  need               Need     @relation(fields: [needId], references: [id], onDelete: Cascade)
  compatibilityScore Decimal  @db.Decimal(4,3)
  coverageScore      Decimal  @db.Decimal(4,3)
  confidenceScore    Decimal  @db.Decimal(4,3)
  explanation        Json     @db.JsonB
  calculatedAt       DateTime @default(now()) @db.Timestamptz(3)

  access             MatchAccess[]

  @@unique([offerId, needId])
  @@index([offerId])
  @@index([needId])
  @@map("matches")
}
```

### 5.2 `match_access`

```prisma
enum AccessType {
  CONTACT
  DETAILS
}

model MatchAccess {
  id             String     @id @default(uuid())
  matchId        String
  match          Match      @relation(fields: [matchId], references: [id], onDelete: Cascade)
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  accessType     AccessType
  grantedAt      DateTime   @default(now()) @db.Timestamptz(3)
  expiresAt      DateTime?  @db.Timestamptz(3)

  @@unique([matchId, organizationId, accessType])
  @@index([organizationId])
  @@map("match_access")
}
```

### 5.3 Outras
- `subscriptions` — plano de cada organização.
- `payments` — eventos/pagamentos.
- `notifications` — notificações.
- `audit_logs` — auditoria de ações sensíveis.

> Separação crítica: **resultado do matching** (`matches`) é independente do **direito de acesso** (`match_access`). Ver [08 §9](./08-matching.md#9-persistência).

---

## 6. JSONB e atributos

### 6.1 Exemplo

```json
{
  "productionType": "CNC",
  "materials": ["aluminium", "steel"],
  "monthlyCapacity": 12000,
  "certifications": ["ISO 9001"],
  "minimumOrderQuantity": 500
}
```

### 6.2 Regras

- O conjunto de atributos **depende da categoria**.
- A chave no `JSONB` corresponde a `attributeDefinitions.key`.
- A validação é feita no serviço contra as definições (tipo, obrigatoriedade, regras) com Zod.
- Atributo em falta é **desconhecido** — relevante para cobertura/confiança ([08 §7](./08-matching.md#7-tratamento-de-dados-incompletos-detalhe)).
- **Não** guardar dados de contacto em `attributes` (evita expor informação protegida).

### 6.3 Exemplo de validação (`validationRules`)

```json
{ "min": 0, "max": 1000000 }
```
```json
{ "options": ["aluminium", "steel", "copper"] }
```

### 6.4 i18n e conteúdo

- A **interface** é traduzida com `next-intl` e **não** depende da base de dados ([09 §10](./09-frontend.md#10-i18n-e-formatação)).
- `user.locale` guarda o locale preferido, usado em emails e formatação.
- **Conteúdo gerado por utilizadores** (títulos e descrições de ofertas/necessidades) é apresentado no idioma em que foi escrito; **não** é traduzido automaticamente.
- **Catálogo** (`categories`, `attribute_definitions`) pode ter `translations` (`JSONB`) com fallback para o valor de `name`:

```json
{
  "en": { "name": "CNC machining", "description": "Metal parts production" }
}
```

- Erros e mensagens de sistema são **códigos** traduzidos na UI, não frases guardadas na base de dados.

---

## 7. Índices

**MVP (obrigatórios, para relações e filtros usados):**

| Tabela | Índice | Motivo |
|---|---|---|
| `member` | `(userId)`, `(organizationId, userId)` único | resolução de permissões |
| `offers` | `(organizationId)`, `(categoryId)`, `(status)` | listagem e filtros |
| `needs` | `(organizationId)`, `(categoryId)`, `(status)` | listagem e filtros |
| `attribute_definitions` | `(categoryId, key)` único | integridade |
| `user` | `email` único | autenticação |

**Pós-MVP (quando houver dados e consultas reais):**

- `GIN` em `offers.attributes` e `needs.attributes` para pesquisas relevantes.
- Índices específicos dos atributos mais usados no matching.
- Índices em `matches(needId)` / `matches(offerId)`.

> O Prisma não exprime índices `GIN` no schema; criá-los numa migração SQL com `CREATE INDEX ... USING GIN`.

**Futuro:**

- `PostGIS` para pesquisas geográficas avançadas.
- `pgvector` para pesquisa semântica com embeddings.

> Regra: **medir antes de indexar em excesso**. Índices adicionais entram com justificação de consulta.

---

## 8. Integridade e constraints

- Relações Prisma com `onDelete` explícito.
- `@unique` onde a duplicação é inválida (`email`, `slug`, `(categoryId,key)`, `(organizationId,userId)`, `(offerId,needId)`, `(matchId,organizationId,accessType)`).
- Enums do Prisma para estados e tipos de acesso.
- Transações (`prisma.$transaction`) para operações multi-tabela (ex.: criar organização + perfil).
- O isolamento por `organizationId` é reforçado na camada de serviços/procedures e testado.

---

## 9. Migrações

- Ferramenta: **Prisma Migrate** ([D1](./12-decisoes-abertas.md#d1-ferramenta-de-migrações--resolvida)).
- Configuração do CLI: `prisma.config.ts` (URL de migração vem de `DIRECT_URL`).
- Localização: `prisma/migrations/`, nomes gerados pelo Prisma.
- Desenvolvimento: `pnpm db:migrate` (`prisma migrate dev`).
- Produção: `pnpm db:deploy` (`prisma migrate deploy`).
- Na v7, `migrate dev` **não** corre `generate` nem o *seed* automaticamente: correr `pnpm db:generate` e o seed explicitamente.
- Alterações que o Prisma não exprime (ex.: `GIN`, `CHECK` complexo) entram numa migração SQL editada e documentada.
- Nunca editar uma migração já aplicada; criar uma nova.
- Alterações destrutivas exigem plano de dados.

**Fluxo de trabalho:**

```
schema.prisma → migrate dev → generate → repositório/serviço → testes
```

**Estado:** a migração `init` (tabelas do Better Auth + domínio) está criada e aplicada. Para aplicar num projeto Supabase, usar `pnpm db:deploy` (o `migrate dev` precisa de uma *shadow database*, que o pooler não disponibiliza).

> Ao usar `auth generate` para atualizar as tabelas do Better Auth, o CLI não resolve `import "server-only"`; é preciso removê-lo temporariamente de `src/server/db/client.ts` (ou importar aí o cliente sem o guard — como já acontece).

---

## 10. Dados iniciais (*seeds*)

`prisma/seed.ts` (executado com `pnpm db:seed` ou `prisma db seed`) contém:

- **Categorias** de exemplo (produção CNC, armazenagem, equipamento).
- **Definições de atributos** correspondentes.

> Os papéis são configurados no Better Auth, não em seed.

---

## 11. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [07 — API](./07-api.md) · [08 — Matching](./08-matching.md) · [05 — Funcionalidades](./05-funcionalidades.md)
