# 04 — Princípios de Implementação

> Regras de trabalho, convenções de código e critérios de qualidade. Este documento tem **precedência alta** em caso de conflito (ver [docs/README §4](./README.md#4-regras-de-precedência-resolução-de-conflitos)).

---

## 1. Princípios gerais

1. **Clareza antes de esperteza.** Código legível e explícito vence abstrações prematuras.
2. **Segurança por defeito.** Nenhuma procedure é pública por omissão; nenhum dado sensível sai sem verificação.
3. **Dados primeiro.** A base de dados é a fonte de verdade; a aplicação não guarda estado de negócio em memória.
4. **Sem surpresas.** Erros explícitos, validação explícita, tipos explícitos.
5. **Fronteiras claras.** Cada módulo tem um dono e uma interface.
6. **Reversibilidade.** Preferir decisões fáceis de reverter enquanto o domínio não estabiliza.
7. **Documentar antes de divergir.** Alterações de comportamento passam primeiro pela documentação.

---

## 2. Convenções de TypeScript

| Tópico | Convenção |
|---|---|
| `strict` | Ativado; `noUncheckedIndexedAccess` recomendado |
| `any` | Proibido; usar `unknown` + validação Zod |
| Imports de tipos | `import type { … }` |
| Nomes | `camelCase` para variáveis/funções; `PascalCase` para tipos/componentes |
| Ficheiros | `kebab-case` (`offer-service.ts`) |
| Alias | `@/` para `src/` |
| Tipos | Preferir `type` a `interface` salvo extensão explícita |
| Enums | Preferir uniões de literais ou enums do Prisma no domínio |
| Assíncrono | `async/await`; tratar erros explicitamente |
| Módulos de servidor | `import "server-only"` em `src/server/**` sensível |

---

## 3. Convenções Next.js

- **RSC por defeito.** `"use client"` apenas em componentes que precisam de estado, efeitos, eventos ou APIs do browser.
- **Limites de cliente pequenos.** Passar dados já resolvidos do servidor para o cliente.
- **Nunca importar `src/server/**` em Client Components.**
- **Segredos só no servidor.** Apenas variáveis `NEXT_PUBLIC_*` chegam ao cliente, e nunca para segredos.
- **Route groups** para organizar áreas: `(public)`, `(auth)`, `(app)`, `(admin)`.
- **`loading.tsx`/`error.tsx`** por segmento quando melhora a experiência.

---

## 4. Fronteiras e dependências

- Cada módulo expõe apenas: tipos de domínio de leitura, funções de serviço e erros públicos.
- **Proibido** importar `repository.ts` de outro módulo.
- **Proibido** aceder diretamente às tabelas de outro módulo; usar o serviço.
- `platform/*` não conhece negócio.
- Violações de fronteira devem ser detetadas em revisão de código.

Ver direções permitidas em [03 — Arquitetura §5](./03-arquitetura.md#5-regras-de-dependência-entre-módulos).

---

## 5. Tratamento de erros

- Erros de domínio são **tipos** (ex.: `OfferNotFoundError`, `InsufficientRoleError`).
- O router traduz para `TRPCError` com `code` estável (`NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `BAD_REQUEST`).
- Erros inesperados são registados com contexto e devolvem `INTERNAL_SERVER_ERROR` sem detalhes internos.
- Registo inclui `requestId` mas **nunca** dados sensíveis (palavras-passe, tokens, contactos).
- Falhas de autorização devolvem `NOT_FOUND` quando revelar existência seria um vazamento ([07 §4](./07-api.md#4-erros)).

---

## 6. Validação

| Nível | Onde | Exemplos |
|---|---|---|
| **Forma** | Procedure tRPC (Zod) | tipos, obrigatoriedade, formato de email |
| **Negócio** | Serviço | transições de estado, limites de plano, regras de categoria |
| **Dados** | Prisma/PostgreSQL | `NOT NULL`, `@unique`, relações, `CHECK` via migração |
| **Atributos (`JSONB`)** | Serviço | validação contra `attribute_definitions` |

**Regra:** nunca confiar em IDs, papéis, preços ou permissões vindos do cliente — são sempre reconfirmados no servidor.

---

## 7. Configuração e segredos

- Configuração validada no arranque com Zod em `src/env.ts`.
- Variáveis previstas: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `EMAIL_*` (futuro).
- Segredos **nunca** entram no repositório (`.gitignore`, `.env.example` sem valores reais).
- `BETTER_AUTH_SECRET` distinto por ambiente; rotação planeada.
- Falhar o arranque se uma variável obrigatória faltar.

---

## 8. Prisma e migrações

- `prisma/schema.prisma` é a fonte do modelo.
- Migrações em `prisma/migrations/`; **nunca** editar uma migração aplicada.
- `prisma migrate dev` em desenvolvimento; `prisma migrate deploy` em produção.
- Alterações destrutivas exigem plano de dados (backfill) e, se possível, *rollback*.
- Usar `select` explícito para não expor campos desnecessários (especialmente contactos).
- Transações (`prisma.$transaction`) para operações multi-tabela.
- SQL bruto só com justificação (ex.: índice `GIN`), sempre em migração.
- Detalhe em [06 — Modelo de dados §9](./06-modelo-de-dados.md#9-migrações).

**Fluxo:**

```
schema.prisma → prisma migrate dev → prisma generate → serviço/repositório → testes
```

---

## 9. Geração de código e tipos

| Mecanismo | Entrada | Saída |
|---|---|---|
| Prisma Client | `schema.prisma` | Client tipado |
| tRPC | Routers + Zod | Tipos inferidos no cliente |
| Next.js | Rotas | Tipos de página/layout |

**Regra:** não se escrevem tipos de API à mão. Se o cliente tRPC não infere, o router está mal composto.

---

## 10. Logging e observabilidade

- **Logs estruturados** (JSON) com `requestId`, `userId` e `organizationId` quando aplicável.
- Proibido registar segredos ou dados pessoais desnecessários.
- Eventos-chave: autenticação, alterações de permissão, desbloqueios, erros de servidor.
- Monitorização/alerta formal ficam para a Fase 7 do [planeamento](./11-planeamento.md).

---

## 11. Testes

| Tipo | Âmbito | Obrigatório |
|---|---|---|
| Unitário | Serviços, matching, validação | Sim |
| Integração | Repositórios e migrações contra PostgreSQL real | Sim |
| Autorização | Acesso cruzado entre organizações | Sim |
| Componentes | Formulários dinâmicos e tabelas críticas | Pós-MVP |
| E2E (leve) | Fluxo registo → empresa → login | Sim (marco M1) |

**Regras:**

- Testes de autorização **não são opcionais** para procedures que tocam recursos de organização.
- Testes de matching cobrem: dados completos, incompletos e incompatíveis.
- CI corre `tsc --noEmit`, lint, testes e valida se as migrações aplicam num banco limpo.

---

## 12. Frontend

- **RSC** para páginas convencionais; **Client Components** para interações complexas.
- Componentes tipados com os tipos inferidos do tRPC.
- Acessibilidade e foco visível tratados por defeito.
- Detalhe em [09 — Frontend](./09-frontend.md).

---

## 13. Documentação e evolução

- Esta pasta é a fonte de verdade do desenho; alterações relevantes começam aqui.
- Cada documento tem secção "Documentos relacionados" para navegação.
- Decisões novas: registar em [12 — Decisões abertas](./12-decisoes-abertas.md) ou promover a decisão tomada em [03 §12](./03-arquitetura.md#12-decisões-arquiteturais-registadas).
- A revisão de consistência está registada em [13](./13-revisao-consistencia.md).

---

## 14. Checklist de revisão (Definition of Done)

Antes de integrar qualquer alteração, confirmar:

- [ ] `tsc --noEmit` e **Biome** (lint + formatação) passam.
- [ ] Testes novos cobrem o comportamento alterado.
- [ ] Testes de autorização/isolamento passam (se aplicável).
- [ ] Migrações Prisma aplicam e revertem sem erro.
- [ ] `prisma generate` e tipos tRPC estão atualizados.
- [ ] Não há segredos nem dados sensíveis em logs ou no repositório.
- [ ] Nenhum campo protegido é devolvido sem verificação de acesso.
- [ ] Nenhuma string visível foi hardcoded (i18n).
- [ ] O build Docker (multi-stage) conclui e a imagem arranca.
- [ ] A documentação relevante foi atualizada.
- [ ] Nenhuma fronteira de módulo foi violada.

---

## 15. Internacionalização e Docker

### 15.1 i18n (obrigatório)

- Nenhuma string visível ao utilizador é escrita diretamente em componentes.
- Usar `next-intl`: `getTranslations` em Server Components, `useTranslations` em Client Components.
- Mensagens em `messages/<locale>.json`, organizadas por namespace (`nav`, `auth`, `offers`, `errors`, `emails`).
- Datas, números e moeda via `next-intl` (`Intl`), nunca com formatação manual.
- Erros de API são **códigos**; a UI traduz (`errors.<code>`).
- O atributo `lang` do `<html>` reflete o locale.
- Conteúdo gerado por utilizadores não é traduzido automaticamente.

### 15.2 Docker (obrigatório)

- `Dockerfile` multi-stage com `output: "standalone"`.
- Imagem de runtime mínima, com o **utilizador não-root**.
- Incluir os motores do Prisma no runtime (`node_modules/.prisma`, `@prisma/client`).
- `docker-compose.yml` com `db` (PostgreSQL, `healthcheck`, volume) e `app`.
- Migrações com `prisma migrate deploy` num passo de *release*.
- Nenhum segredo *baked* na imagem; configuração só por variáveis de ambiente.
- Healthcheck em `/api/health`.

---

## 16. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [06 — Modelo de dados](./06-modelo-de-dados.md)
- [07 — API](./07-api.md) · [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md)
- [11 — Planeamento](./11-planeamento.md)
