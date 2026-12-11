# 03 — Arquitetura

> Descreve a **forma** da aplicação: estilo arquitetural, módulos, fronteiras, fluxo de um pedido e integração entre Server Components, Client Components e tRPC.

---

## 1. Estilo arquitetural

**Monólito modular na aplicação Next.js autenticada**, organizada em **módulos de servidor** com responsabilidades bem definidas e fronteiras explícitas. O site público é uma aplicação Next.js separada, sem base de dados nem autenticação.

**Porquê:**

- A app e o site público têm deploys e domínios independentes; dentro da app mantém-se um único monólito modular.
- TypeScript de ponta a ponta na app, com contratos tRPC inferidos.
- Fronteiras claras permitem extrair módulos no futuro **sem reescrever**.
- Contraria a complexidade prematura de microserviços, mantendo opção de evolução.

**Regra central:** cada módulo controla os seus dados e expõe uma **interface de serviço**. Nenhum módulo acede diretamente ao repositório de outro.

---

## 2. Arquitetura de contexto

```mermaid
graph TD
    U[Utilizador / Empresa] -->|HTTPS| NEXT[Next.js App Router<br/>RSC + Client Components]
    NEXT -->|tRPC| API[tRPC Routers]
    NEXT -->|/api/auth/*| BA[Better Auth]
    API -->|Prisma Client| DB[(PostgreSQL)]
    BA -->|Prisma adapter| DB
    API -->|SMTP*| MAIL[Email transacional*]
    API -->|API*| PAY[Pagamentos*]
    API -->|não na 1ª versão| AI[Serviço IA*]

    classDef ext fill:#eee,stroke:#999,stroke-dasharray:4 3;
    class MAIL,PAY,AI ext;
```

**Legenda:** `*` = integração futura / decisão em aberto ([12](./12-decisoes-abertas.md)). Em desenvolvimento, o email pode ser registado em log ou capturado localmente.

---

## 3. Estrutura de pastas

```text
project/
├── src/
│   ├── app/                        # rotas (App Router)
│   │   ├── [locale]/               # segmento de idioma (pt, en)
│   │   │   ├── (auth)/             # entrar, registar, recuperar
│   │   │   ├── (app)/              # área autenticada (mercado, empresa, matches, admin)
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx            # entrada: login ou empresa ativa
│   │   └── api/                    # não localizado
│   │       ├── auth/[...all]/route.ts   # handler do Better Auth
│   │       ├── trpc/[trpc]/route.ts     # handler tRPC
│   │       └── health/route.ts          # health check
│   ├── i18n/
│   │   ├── routing.ts              # locales, navegação
│   │   └── request.ts              # resolução de mensagens por pedido
│   ├── components/
│   │   ├── ui/                     # componentes shadcn/ui
│   │   └── shared/                 # componentes transversais
│   ├── features/                   # UI por domínio (offers, needs, matching…)
│   ├── server/
│   │   ├── api/
│   │   │   ├── trpc.ts             # init, contexto, procedure builders
│   │   │   ├── root.ts             # appRouter
│   │   │   ├── caller.ts           # caller para RSC
│   │   │   └── routers/            # routers tRPC por módulo
│   │   ├── auth/                   # configuração Better Auth + access control
│   │   ├── db/                     # Prisma Client
│   │   ├── modules/                # serviços e repositórios por domínio
│   │   │   ├── categories/
│   │   │   ├── organizations/
│   │   │   ├── offers/
│   │   │   ├── needs/
│   │   │   ├── matching/
│   │   │   ├── billing/
│   │   │   ├── notifications/
│   │   │   └── admin/
│   │   └── platform/               # env, email, logging, erros
│   ├── lib/                        # utilitários partilhados
│   ├── env.ts                      # validação de variáveis de ambiente
│   └── proxy.ts                    # locale + proteção de rotas (Next.js 16+)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── messages/
│   ├── pt.json                     # traduções (pt-PT)
│   └── en.json                     # traduções (inglês)
├── public/
├── docker-compose.yml              # PostgreSQL 18 + MailDev (desenvolvimento local)
├── next.config.ts
├── package.json
├── tsconfig.json
└── README.md
```

> **Fronteira importante:** `src/server/**` nunca é importado por Client Components. Usa `import "server-only"` nos módulos sensíveis.

---

## 4. Módulos e responsabilidades

| Módulo | Responsabilidade | Dados que controla |
|---|---|---|
| `auth` | Configuração do Better Auth, *access control*, helpers de sessão | `user`, `session`, `account`, `verification` |
| `organizations` | Empresas: perfil, membros, convites e papéis (plugin de organizações) | `organization`, `member`, `invitation`, `company_profiles` |
| `categories` | Categorias e definições de atributos | `categories`, `attribute_definitions` |
| `offers` | CRUD e ciclo de vida de ofertas | `offers` |
| `needs` | CRUD e ciclo de vida de necessidades | `needs` |
| `matching` | Candidatos, pontuação, explicação, partilha de contactos | `matches` |
| `billing` | Subscrições e pagamentos | `subscriptions`, `payments` |
| `notifications` | Notificações e comunicações | `notifications` |
| `admin` | Gestão do catálogo, moderação, suporte | (usa os restantes módulos) |
| `platform/*` | Infraestrutura transversal (sem regras de negócio) | — |

---

## 5. Regras de dependência entre módulos

**Princípios:**

1. **Sem dependências cíclicas.**
2. **Só através de serviços.** Um módulo importa apenas a interface pública de outro, nunca o repositório.
3. **`platform/*` não depende de módulos de negócio.**
4. **Apropriação de dados.** Só o dono escreve na sua tabela; outros módulos leem via serviço.

**Direções permitidas (exemplo):**

```mermaid
graph TD
    offers --> organizations
    offers --> categories
    needs --> organizations
    needs --> categories
    matching --> offers
    matching --> needs
    matching --> categories
    matching --> organizations
    billing --> matching
    billing --> organizations
    notifications --> organizations
    admin --> categories
    admin --> organizations
    admin --> offers
    admin --> needs

    offers -.proibido.-> matching
    matching -.proibido.-> billing
```

| De | Para | Permitido |
|---|---|---|
| `offers`, `needs` | `organizations`, `categories` | ✅ |
| `matching` | `offers`, `needs`, `categories`, `organizations` | ✅ |
| `billing` | `matching`, `organizations` | ✅ |
| `matching` | `billing` | ❌ (seria ciclo) |
| `offers` | `matching` | ❌ (matching consulta ofertas, não o contrário) |

---

## 6. Camadas internas de um módulo

Cada módulo de servidor segue a mesma forma:

```text
src/server/modules/<modulo>/
├── service.ts      # regras de negócio e orquestração
├── repository.ts   # leitura/escrita via Prisma
├── schemas.ts      # schemas Zod de input/output
├── types.ts        # tipos de domínio e DTOs
└── errors.ts       # erros de domínio
```

**Regras:**

- O **router tRPC** valida a forma e chama o serviço; não contém regras de negócio.
- O **serviço** não conhece HTTP nem Prisma diretamente; depende de interfaces de repositório.
- O **repositório** não decide permissões; só persiste e lê.
- A **validação de forma** ocorre na procedure (Zod); a **validação de negócio** e de **permissões** no serviço.

---

## 7. Ciclo de vida de um pedido

### 7.1 Leitura em Server Component (RSC)

```mermaid
sequenceDiagram
    participant B as Browser
    participant RSC as Server Component
    participant C as tRPC Caller
    participant S as Service
    participant DB as PostgreSQL

    B->>RSC: GET /pt/app/matches
    RSC->>RSC: Resolver locale e mensagens
    RSC->>RSC: Resolver sessão (Better Auth)
    RSC->>C: caller.match.list(...)
    C->>C: Contexto + autorização
    C->>S: Caso de uso
    S->>DB: Prisma
    DB-->>S: Dados
    S-->>RSC: DTO
    RSC-->>B: HTML (sem JS desnecessário)
```

### 7.2 Mutação em Client Component

```mermaid
sequenceDiagram
    participant C as Client Component
    participant T as tRPC Router
    participant S as Service
    participant DB as PostgreSQL

    C->>T: mutation (input validado por Zod)
    T->>T: Sessão + organização + papel
    T->>S: Caso de uso
    S->>S: Regras de negócio
    S->>DB: Prisma (transação, se necessário)
    DB-->>S: Resultado
    S-->>T: DTO
    T-->>C: Resposta tipada
    C->>C: Invalidar queries / router.refresh()
```

---

## 8. Integração UI ↔ servidor

| Modo | Onde | Como obtém dados |
|---|---|---|
| **RSC** | Páginas e layouts | `createCaller()` no servidor, com o contexto do pedido |
| **Client Component** | Formulários, filtros, tabelas | Hooks tRPC (`trpc.<router>.<proc>.useQuery/useMutation`) |
| **Better Auth** | Login, registo, organizações, convites | `authClient` no browser; `auth.api` no servidor |

**Regras:**

1. O **servidor é a única fonte de autorização**. RSC e Client Components são apresentação.
2. Não se importa `src/server/**` em Client Components.
3. Após uma mutação, invalidar as queries relevantes e/ou chamar `router.refresh()` para manter RSC e cliente coerentes.
4. Autenticação e organizações **não** passam por tRPC: usam o Better Auth diretamente ([07 §3](./07-api.md#3-autenticação-e-organizações)).
5. O **locale** é resolvido pelo segmento de rota e propagado no contexto; erros de API são códigos que a UI traduz.

---

## 9. Multi-tenancy: a empresa como fronteira

O isolamento é feito por **organização** (`organization.id`):

- Cada recurso de negócio tem `organizationId`.
- O `organizationProcedure` resolve a organização ativa a partir da sessão e **verifica a associação** do utilizador.
- Toda a query sensível é **sempre filtrada por `organizationId`** — nunca se confia em IDs enviados pelo cliente.
- Testes obrigatórios de **acesso cruzado** entre empresas ([10 §8](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas)).

**Fluxo de autorização (resumo):**

```text
sessão válida? → organização ativa? → utilizador é membro? → papel suficiente? → recurso pertence à organização? → permitir : negar
```

---

## 10. Erros e respostas

- Erros de domínio são tipos próprios em cada módulo (`errors.ts`).
- O router traduz erros de domínio para `TRPCError` com um `code` estável.
- O cliente recebe `{ code, message, data }` consistente; erros de validação incluem `zodError`.
- Catálogo e formato em [07 — API §4](./07-api.md#4-erros).

---

## 11. Pontos de extensão previstos

| Extensão | Onde encaixa | Quando |
|---|---|---|
| API pública REST | route handlers por cima dos serviços | Pós-MVP |
| Pesquisa semântica (embeddings) | `matching` + `pgvector` | Pós-MVP |
| Geoespacial | `companies`/`offers` + `PostGIS` | Pós-MVP |
| IA de extração | módulo `ai` ou serviço Python | Pós-MVP |
| Notificações avançadas | `notifications` | Pós-MVP |
| Extração de módulo | separar `matching` em serviço | Só com necessidade real |

Cada extensão foi desenhada para **não reescrever** o núcleo.

---

## 12. Decisões arquiteturais registadas

| # | Decisão | Justificação | Reversibilidade |
|---|---|---|---|
| A1 | Monólito modular numa app Next.js | Simplicidade + fronteiras | Média |
| A2 | Autorização em *procedure builders* + serviço | Defesa em profundidade | Alta |
| A3 | Dados por módulo (sem acesso cruzado a repositórios) | Fronteiras claras | Média |
| A4 | RSC para páginas, Client Components para interações | Adequação ao caso | Alta |
| A5 | tRPC como único contrato interno | Tipos de ponta a ponta | Média |
| A6 | Empresa = organização Better Auth + `company_profiles` | Reaproveitar convites/papéis | Média |
| A7 | Prisma como acesso a dados | Produtividade + tipos | Média |
| A8 | i18n com `next-intl` e rotas `/[locale]` | Internacionalização desde o início | Alta |
| A9 | Compose só com PostgreSQL; imagem da app adiada | Simplicidade em dev | Alta |

> Decisões ainda abertas em [12 — Decisões abertas](./12-decisoes-abertas.md).

---

## 13. Documentos relacionados

- [02 — Stack](./02-stack.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [06 — Modelo de dados](./06-modelo-de-dados.md) · [07 — API](./07-api.md) · [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md)
