# 09 — Frontend

> Organização da interface no Next.js App Router: quando usar Server Components, quando usar Client Components, mapa de páginas, design system e integração com o tRPC.

---

## 1. Princípios

1. **O servidor decide; a UI apresenta.** Autorização e regras de negócio vivem no servidor.
2. **RSC por defeito.** JavaScript de cliente só onde há interatividade real.
3. **Limites de cliente pequenos.** Passar dados resolvidos do servidor para o cliente.
4. **Sem duplicação de renderização.** A mesma área do DOM não é controlada por RSC e por um Client Component em simultâneo.
5. **Consistência visual.** Tokens e componentes partilhados.
6. **Acessibilidade por defeito.**

---

## 2. Regra de fronteira: RSC vs. Client Components

> **Regra:** um Client Component (`"use client"`) só entra quando precisa de estado, efeitos, eventos, APIs do browser ou hooks de dados no cliente.

| Critério | RSC | Client Component |
|---|---|---|
| Páginas institucionais e de conta | ✅ | — |
| Listagens e detalhes | ✅ | — |
| Formulários dinâmicos por categoria | — | ✅ |
| Pesquisa avançada e filtros | — | ✅ |
| Resultados de matching e explicações | — | ✅ |
| Tabelas administrativas complexas | — | ✅ |
| Componentes com `onClick`/estado local | — | ✅ |

**Boas práticas:**

- Começar tudo como RSC e "descer" `"use client"` para o menor componente possível.
- Não importar `src/server/**` em Client Components.
- Passar apenas os dados necessários (não o objeto inteiro) para o cliente.
- Usar `Suspense` e `loading.tsx` para estados de carregamento.

---

## 3. Mapa de páginas

Todas as rotas de página são prefixadas pelo **locale** (`/[locale]/...`); as rotas `/api/*` **não** são localizadas.

| Rota | Página | Tipo | Acesso |
|---|---|---|---|
| `/` | Entrada da app: login ou empresa ativa | RSC | Autenticado (redireciona) |
| `/market` | Mercado: tabs Ofertas e Necessidades | RSC + Client | Autenticado |
| `/offers/[id]` | Detalhe de oferta | RSC + Client | Autenticado (só `ACTIVE`) |
| `/needs/[id]` | Detalhe de necessidade | RSC + Client | Autenticado (só `ACTIVE`) |
| `/companies/[slug]` | Perfil de empresa | RSC | Autenticado (só conteúdo `ACTIVE`) |
| `/sign-up` | Registo | RSC + form cliente | Público |
| `/sign-in` | Login | RSC + form cliente | Público |
| `/forgot-password` | Recuperação de palavra-passe | RSC + form cliente | Público |
| `/reset-password` | Definição de nova palavra-passe | RSC + form cliente | Público |
| `/onboarding` | Onboarding (criar empresa) | RSC + form cliente | Autenticado |
| `/account` | Definições de conta, segurança e privacidade | RSC + form cliente | Autenticado |
| `/company` | Dashboard da empresa | RSC | Autenticado |
| `/matches` | Correspondências da empresa (filtros por publicação ou empresa) | RSC + Client | Autenticado |
| `/company/profile` | Perfil da empresa (nome, descrição, website, localização) | RSC + form cliente | Autenticado |
| `/company/team` | Gestão de equipa e permissões | RSC + tabela cliente | Autenticado |
| `/company/publish` | Ponto de entrada para publicar: oferta ou necessidade | RSC | Autenticado |
| `/company/offers` | Ofertas da empresa, quota e ações | RSC | Autenticado |
| `/company/offers/new` | Criar oferta (formulário dinâmico) | Client | Autenticado |
| `/company/offers/[id]/edit` | Editar oferta | Client | Autenticado |
| `/company/needs` | Necessidades da empresa, quota e ações | RSC | Autenticado |
| `/company/needs/new` | Criar necessidade | Client | Autenticado |
| `/company/needs/[id]/edit` | Editar necessidade | Client | Autenticado |
| `/accept-invitation/[id]` | Aceitar convite | Client | Autenticado |
| `/subscription` | Subscrição e limites | RSC | Autenticado — previsto (Sprint 1) |
| `/admin` | Painel administrativo (visão geral real) | RSC | Admin — allowlist `ADMIN_EMAILS` (Sprint 4) |
| `/admin/categories` | Catálogo editável (categorias + atributos) | Client | Admin — allowlist `ADMIN_EMAILS` (Sprint 4) |
| `/admin/moderation` | Moderação + auditoria | Client | Admin — allowlist `ADMIN_EMAILS` (Sprint 4) |
| `/contacto` (EN `/contact`) | Contactos do site público | Site público | Externo (`NEXT_PUBLIC_SITE_URL`) |
| `/legal/privacidade` (alias `/legal/privacy`) | Política de privacidade | Site público | Externo (`NEXT_PUBLIC_SITE_URL`) |
| `/legal/termos` (alias `/legal/terms`) | Termos de utilização | Site público | Externo (`NEXT_PUBLIC_SITE_URL`) |
| `/app/search` | Pesquisa avançada | Client | Autenticado — pós-MVP |
| `/app/notifications` | Notificações interativas / chat | Client | Futuro |

> **Redirects atuais:** `/offers` → `/market?tab=offers`, `/needs` → `/market?tab=needs`, `/discover` → `/market`, `/market?tab=forYou` → `/matches` (com sessão) ou `/sign-in?next=/matches` (visitante), `/team` → `/company/team`, `/app/offers/*` → `/company/offers/*`, `/app/needs/*` → `/company/needs/*`.

> **Nota:** uma página pode ser RSC e conter um form cliente; a regra é não sobrepor controlo na **mesma região** do DOM.

### 3.1 Descoberta reservada e pesquisa

- **Site público separado:** landing, Contacto e Legal vivem no projeto `capcapacity-site` (`NEXT_PUBLIC_SITE_URL`). A app não serve essas páginas; `proxy.ts` redireciona `/help` (legado) para `/contacto` ou `/contact`, e `/legal/*` para o site público; a raiz `/` vai para login ou empresa ativa.
- **Gate de sessão:** `src/proxy.ts` protege `/market`, `/offers`, `/needs` e `/companies`, além das restantes rotas da aplicação. As páginas verificam a sessão no servidor e as procedures de pesquisa, listagens e perfis usam `protectedProcedure`.
- **Só `ACTIVE`:** o mercado, os detalhes e os perfis devolvem publicações ativas com projeção explícita. Contactos, email, telefone e `metadata` não entram nesses payloads; o contacto da contraparte só aparece em correspondências (`/matches`).
- **Mercado vs. correspondências:** `/market` exige sessão e tem dois separadores, Ofertas e Necessidades, com `?tab=` no URL e histórico (`push`). As correspondências também exigem sessão e aceitam deep links `?listing=offer:{id}`, `?listing=need:{id}` (ou `?offer=`/`?need=`) e `?company={slug}`; o filtro ativo é visível e pode ser limpo.
- **CTAs de contacto:** os detalhes e perfis exigem sessão e encaminham para `/matches?listing=...` ou `/matches?company={slug}`. Os visitantes são enviados para `/sign-in` com o destino original preservado.
- **Pesquisa no servidor:** `search.listings({ kind, q, categoryId, …filtros, cursor, limit, sort })` corre FTS pt-PT + `unaccent` + `pg_trgm` sobre todo o catálogo `ACTIVE`. A UI faz debounce de 300 ms, guarda `q`, `category`, `sort` e os restantes filtros no URL (back/forward e links partilhados) e usa “Carregar mais” (cursor opaco, até 200 resultados).
- **Filtros e facetas server-side:** localização, tipo, material, capacidade mínima, certificações (qualquer uma), temperatura e disponibilidade são SQL parametrizado; “Maior capacidade” também é global. O mercado exclui as publicações da própria empresa. A UI usa as facetas devolvidas pelo servidor para as opções e mostra o `total`, não apenas os itens carregados. As facetas de valores são limitadas pela categoria, mas não por `q` nem pelos restantes filtros, para as opções não desaparecerem ao combinar filtros; a lista de categorias é sempre completa, para se poder trocar a qualquer momento. O painel adapta os filtros à categoria: `filterSupport` (a partir dos atributos filtráveis) esconde o tipo, a temperatura e a capacidade mínima quando a categoria não os tem, e os filtros que deixam de se aplicar são limpos ao trocar de categoria.
- **Mobile:** a pesquisa fica no topo; os filtros abrem num `<dialog>` nativo em bottom sheet (Esc, foco preso e devolução do foco ao botão “Filtros”). Os resultados começam imediatamente abaixo da pesquisa, sem passar pelo painel completo. `radius`/`verified` continuam a ser apenas demo e client-side.
- **Data de publicação:** as listagens do mercado ordenam por `publishedAt`, não por `createdAt`. A data é preenchida ao publicar e preservada ao editar/pausar/arquivar.
- **SEO:** o site público tem o seu próprio sitemap e robots. A app inteira fica `noindex`, e o `robots.ts` da app bloqueia tudo; não há sitemap na app.
### 3.2 Área `/admin` (Sprint 4)

As páginas vivem em `(app)/admin`, mas têm um guard adicional. O layout e cada página chamam `requirePlatformAdmin` (sessão + `ADMIN_EMAILS`) no servidor; fora da allowlist devolvem 404. As procedures `admin.*` usam `platformAdminProcedure` e devolvem `FORBIDDEN`. A interface nunca é a autoridade: esconder um link não protege nada.

### 3.3 Publicação e gestão (Sprint 6)

- **Um ponto de entrada:** `/company/publish` oferece duas escolhas — “Tenho capacidade disponível” → `/company/offers/new` e “Preciso de capacidade” → `/company/needs/new`. O company nav e os cabeçalhos das listas apontam para esta página; as rotas profundas continuam a funcionar.
- **Quota visível:** as listas e o formulário de criação mostram “2/3 publicações”, calculado no servidor a partir de `FREE_PLAN_LIMITS` e de `offer.listMine`/`need.listMine` (rascunhos e pausadas contam; arquivadas não). Quando o limite está cheio, aparece uma CTA para a lista com as publicações a arquivar. A validação continua a ser feita no servidor.
- **Estados explícitos:** o formulário inclui `DRAFT`, `ACTIVE` e `PAUSED`; o rótulo do botão segue a intenção (“Guardar rascunho”, “Publicar”, “Guardar como pausada”, “Guardar alterações”). Uma publicação `ARCHIVED` é apresentada em leitura, sem submit.
- **Ações destrutivas:** arquivar abre uma confirmação nativa (`<dialog>`) com o nome da publicação e a consequência; nunca dispara num único clique. Publicações arquivadas não mostram editar/arquivar.
- **Sem perda silenciosa:** mudar de categoria com atributos preenchidos pede confirmação antes de limpar os valores.

---

## 4. Estrutura de pastas

```text
src/
├── app/
│   ├── [locale]/                   # segmento de idioma (pt, en)
│   │   ├── (auth)/                 # entrar, registar, recuperar
│   │   ├── (app)/                  # área autenticada (noindex): mercado, detalhes, empresas, matches, company
│   │   │   ├── market/
│   │   │   ├── offers/[id]/
│   │   │   ├── needs/[id]/
│   │   │   ├── companies/[slug]/
│   │   │   └── admin/              # admin guardado por ADMIN_EMAILS
│   │   ├── layout.tsx              # <html lang={locale}>
│   │   └── page.tsx                # entrada da app: login ou empresa ativa
│   ├── api/                        # não localizado
│   │   ├── auth/[...all]/route.ts
│   │   ├── trpc/[trpc]/route.ts
│   │   └── health/route.ts
│   └── globals.css
├── components/
│   ├── ui/                         # shadcn/ui
│   └── shared/                     # header, footer, empty states…
├── features/
│   ├── offers/
│   │   ├── components/
│   │   └── hooks/
│   ├── needs/
│   ├── matching/
│   └── admin/
├── server/                         # ver 03 — Arquitetura
├── i18n/
│   ├── routing.ts                  # locales e navegação
│   ├── request.ts                  # mensagens por pedido
│   └── navigation.ts               # Link/redirect cientes do locale
├── lib/
│   ├── trpc/                       # cliente tRPC (React)
│   ├── auth-client.ts              # cliente Better Auth
│   └── utils.ts
├── env.ts
└── proxy.ts                        # locale + proteção de rotas (Next.js 16+)

messages/
├── pt.json
└── en.json
```

---

## 5. Dados e mutações

### 5.1 Leitura em Server Component

```ts
const caller = await createCaller();
const { items } = await caller.offer.list({ limit: 20 });
```

### 5.2 Leitura em Client Component

```tsx
const { data, isLoading } = trpc.offer.list.useQuery({ limit: 20 });
```

### 5.3 Mutação

```tsx
const createOffer = trpc.offer.create.useMutation({
  onSuccess: () => {
    router.refresh();
    router.push("/company/offers");
  },
});
```

**Regras:**

- Mutações usam tRPC, não `fetch` manual.
- Depois de mutar, invalidar queries (`utils.*.invalidate()`) e/ou `router.refresh()`.
- Estados de **loading**, **vazio** e **erro** são sempre tratados.
- Autenticação e organizações usam `authClient` ([07 §3](./07-api.md#3-autenticação-e-organizações)).
- O **locale** faz parte do contexto do servidor; não é enviado em cada input.

---

## 6. Design system

> A fundação visual, os tokens e as regras de contraste estão em
> [14 — Fundação visual](./14-design-system.md). A fonte de verdade dos tokens
> é `src/app/globals.css`.

- **Tailwind** define espaçamento, tipografia, cor e estados.
- **shadcn/ui** fornece a base de componentes (botões, diálogos, formulários, tabelas), copiada para o repositório e adaptável.
- **Tokens** (3 camadas) propostos:
  1. **Primitivos** — valores brutos (`--color-blue-600`, tamanhos, raios).
  2. **Semânticos** — intenção (`--color-primary`, `--color-danger`, `--surface`, `--text-muted`).
  3. **Componente** — específicos (`--button-height`, `--card-padding`).
- Estados obrigatórios por componente: *default*, *hover*, *focus-visible*, *disabled*, *loading*, *error*.

---

## 7. Acessibilidade

- Navegação completa por teclado; foco visível.
- Componentes Base UI (via shadcn/ui) usados com rótulos corretos.
- Formulários com `label` associado e erros anunciados.
- Contraste adequado.
- O atributo `lang` do `<html>` reflete o locale (definido no layout `[locale]`).
- Respeitar `prefers-reduced-motion`.
- Atualizações assíncronas anunciadas quando relevante (`aria-live`).

---

## 8. Performance

- RSC por defeito para reduzir JavaScript no cliente.
- `Suspense` + `loading.tsx` para *streaming*.
- Evitar cascatas de pedidos no cliente; resolver dados no servidor quando possível.
- Imagens com `next/image`.
- Medir antes de otimizar.

#### Área autenticada (`(app)`) — Partial Prerendering

A área autenticada lê a sessão a cada pedido. Em vez de tornar a rota totalmente dinâmica, usa-se **Partial Prerendering**: a *shell* (header, nav) é pré-renderizada e a parte dependente da sessão é transmitida em *streaming* dentro de `<Suspense>` (as rotas aparecem como `◐` no build).

O **gate de autenticação** (redirecionar quem não tem sessão) vive no `src/proxy.ts`, com `getSessionCookie` (verificação otimista do cookie). A validação real da sessão acontece sempre no servidor, nas páginas e ações.

---

## 9. Formulários dinâmicos

Para ofertas e necessidades (Client Components):

1. Carregar `attributeDefinitions` da categoria escolhida (via tRPC).
2. Gerar campos conforme `dataType` (`STRING`, `NUMBER`, `INTEGER`, `BOOLEAN`, `ARRAY`, `OBJECT`, `DATE`).
3. Aplicar `isRequired` e `validationRules` no cliente **e** no servidor.
4. Suportar arranjo dinâmico de listas (ex.: `materials`).
5. Mostrar o que falta; permitir guardar como `DRAFT` ou `PAUSED`.
6. Usar `react-hook-form` + `@hookform/resolvers/zod` (proposta) para integração com os schemas.
7. Validar no clique (não desativar o submit como *gate*): atributos obrigatórios usam `required`, `aria-invalid` e `aria-describedby`; o erro aparece junto ao campo e o foco vai para o primeiro inválido.
8. Distinguir o rótulo do botão: “Guardar rascunho”, “Publicar”, “Guardar como pausada” ou “Guardar alterações”. Uma publicação `ARCHIVED` não tem submit.
9. Pedir confirmação antes de mudar de categoria com valores preenchidos, para não apagar atributos em silêncio. Placeholders e mensagens vivem em `messages/pt.json` e `messages/en.json`.

> A validação do cliente é conveniência; a **validação autoritativa é no servidor** ([04 §6](./04-principios-implementacao.md#6-validação)).

---

## 10. i18n e formatação

Internacionalização com **`next-intl`**, desde o início.

| Tema | Decisão |
|---|---|
| Locales | `pt` (default) e `en` |
| Rotas | **Por URL**, com prefixo `/[locale]` sempre (`/pt/...`, `/en/...`); `/api/*` não localizado |
| Mensagens | `messages/pt.json` e `messages/en.json`, por namespace |
| Negociação | `proxy.ts` resolve o locale (rota → preferência → `Accept-Language`) |
| Servidor | `getTranslations` / `getFormatter` |
| Cliente | `useTranslations` / `useFormatter` |
| Navegação | `Link`/`redirect` de `i18n/navigation.ts` (mantêm o locale) |
| Formatação | Datas, números e moeda via `Intl` (`next-intl`) |
| Emails | Renderizados no locale do destinatário (`user.locale`) |
| Conteúdo | Texto gerado por utilizadores não é traduzido automaticamente |
| Catálogo | Categorias/atributos com `translations` (`Pós-MVP`) ([06 §6.4](./06-modelo-de-dados.md#64-i18n-e-conteúdo)) |

**Regras:**

- Nenhuma string visível é escrita diretamente em componentes; usar chaves de tradução.
- Erros da API são **códigos**; a UI traduz `errors.<code>`.
- Espaços por namespace: `nav`, `auth`, `company`, `offers`, `needs`, `matching`, `errors`, `emails`.
- Textos com plural/género usam as mensagens ICU do `next-intl`.
- O locale é sempre resolvido no servidor; o cliente não o escolhe por pedido.

---

## 11. Convenções de componentes

- Componentes pequenos e de responsabilidade única.
- Pastas por funcionalidade em `features/`.
- Sem lógica de negócio em componentes de apresentação — usa *hooks* e procedures.
- Estilos via Tailwind e tokens; evitar CSS ad-hoc.
- `"use client"` no topo do menor componente possível.
- Nenhuma string visível é escrita diretamente; usar chaves de tradução.

---

## 12. Documentos relacionados

- [02 — Stack](./02-stack.md) · [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [07 — API](./07-api.md) · [05 — Funcionalidades](./05-funcionalidades.md)
