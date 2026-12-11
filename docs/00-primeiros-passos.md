# 00 — Primeiros passos (setup local)

Guia para quem clona o repositório pela primeira vez. Objetivo: ter a aplicação a correr em `localhost` e a base de dados com dados, em poucos minutos.

> Para o desenho do produto e da arquitetura, começa em [docs/README.md](./README.md). Este documento é só mão na massa.

---

## 1. O que precisas

| Ferramenta | Versão | Verificar |
|---|---|---|
| Node.js | 20+ (recomendado 24, ver `.nvmrc`) | `node -v` |
| pnpm | 9+ | `pnpm -v` |
| Docker + Docker Compose | recente | `docker compose version` |
| Git | qualquer | `git --version` |

Portas livres no teu computador:

- **3000** — servidor Next.js (muda facilmente, ver §5)
- **5433** — PostgreSQL do Docker Compose
- **1025** / **1080** — MailDev SMTP/UI (opcional, perfil `mail`)

Se não tiveres `pnpm`:

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

---

## 2. Clonar e instalar

```bash
git clone <url-do-repositorio> capcapacity
cd capcapacity
pnpm install
```

---

## 3. Criar o `.env`

```bash
cp .env.example .env
```

O `.env.example` traz o **Perfil A (PostgreSQL local em Docker)** já pronto:

```dotenv
DATABASE_URL=postgresql://capcapacity:capcapacity@localhost:5433/capcapacity
DIRECT_URL=postgresql://capcapacity:capcapacity@localhost:5433/capcapacity
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3000
```

O site público vive no projeto/repositório `capcapacity-site` e corre em
`http://localhost:3001`; a app corre em `http://localhost:3000`.

Falta só o segredo de autenticação. Gera um e cola em `BETTER_AUTH_SECRET`:

```bash
openssl rand -base64 32
```

> ⚠️ `BETTER_AUTH_SECRET` tem de ter **32 caracteres ou mais**. Se for mais curto, o servidor recusa arrancar com `Configuração de ambiente inválida` (ver `src/env.ts`).

Os perfis **B (Postgres direto)** e **C (Supabase)** estão comentados no próprio `.env.example` — escolhe um e comenta o Perfil A.

---

## 4. Preparar a base de dados

```bash
docker compose up -d db     # arranca o PostgreSQL 18 na porta 5433
docker compose ps           # a coluna STATUS deve mostrar "healthy"

pnpm db:generate            # gera o cliente Prisma em src/generated/prisma
pnpm db:migrate             # aplica as migrações (cria as tabelas)
pnpm db:seed                # catálogo inicial: categorias + atributos
```

Notas:

- `pnpm db:generate` é **obrigatório na primeira vez**: `src/generated` está no `.gitignore`, por isso não vem no clone.
- O seed é **idempotente** (`upsert`) — podes correr `pnpm db:seed` as vezes que quiseres.
- O seed **não cria utilizadores**. Crias a tua conta pela interface (§5).
- Contra Supabase, usa `pnpm db:deploy` em vez de `pnpm db:migrate` (ver README).

---

## 5. Arrancar a aplicação

```bash
pnpm dev
```

Abre:

| URL | O que é |
|---|---|
| http://localhost:3000 | redireciona para `/pt` (ou `/en`) |
| http://localhost:3000/pt | entrada da app (redireciona para login) |
| http://localhost:3000/api/health | health check (200 = app + BD OK, 503 = BD em baixo) |
| http://localhost:3000/pt/sign-up | criar conta |

Depois de criar conta: onboarding → área da empresa → descobrir ofertas/necessidades.

Emails (verificação, reset de password, convites) **não saem** por omissão em desenvolvimento: são impressos no terminal do `pnpm dev` com o prefixo `[email]`. Para os ver numa caixa de correio local, usa o MailDev:

```bash
docker compose --profile mail up -d
```

No `.env`, ativa o provider SMTP e, se quiseres testar o bloqueio de login, a verificação:

```dotenv
EMAIL_PROVIDER=smtp
EMAIL_SMTP_HOST=localhost
EMAIL_SMTP_PORT=1025
EMAIL_SMTP_SECURE=false
REQUIRE_EMAIL_VERIFICATION=true
```

Abre <http://localhost:1080> e cria conta ou pede recuperação. As mensagens aparecem no MailDev; os links de verificação e reset funcionam localmente. Para inspecionar rapidamente os três templates:

```bash
pnpm email:test --to demo@capcapacity.pt
```

### Build de produção local (standalone)

O `next start` não suporta `output: "standalone"`. O projeto tem dois atalhos:

```bash
# Opção A — setup completo: PostgreSQL + MailDev + Prisma + migrações + seed
#             + build + servidor standalone
pnpm local:up

# Opção B — passo a passo (reutiliza a BD já preparada)
pnpm build
pnpm start            # http://localhost:3000
```

O `pnpm start` (via `scripts/start-local.mjs`) carrega o `.env`, copia `public/`
e `.next/static/` para dentro de `.next/standalone` (como o build standalone de
produção) e arranca o servidor. O `pnpm local:up` arranca também o MailDev e
envia os emails por SMTP para <http://localhost:1080>; sem MailDev, os emails
são impressos no terminal. Variáveis úteis:

```bash
PORT=3100 pnpm start          # outra porta (alinha BETTER_AUTH_URL no .env)
SKIP_BUILD=1 pnpm local:up    # reutiliza o build existente
ENV_FILE=.env.demo pnpm start # outro ficheiro de ambiente
```

### Correr noutra porta

Se a 3000 estiver ocupada, corre noutra porta **e** atualiza o `.env` para a mesma:

```bash
# .env
NEXT_PUBLIC_APP_URL=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3001
```

```bash
PORT=3001 pnpm dev    # → http://localhost:3001/pt
```

As duas variáveis têm de bater com a porta real: `BETTER_AUTH_URL` é o `baseURL` do Better Auth (redirects e cookies). Em desenvolvimento as origens `3000`, `3001` e `3002` já são aceites para CSRF (`src/lib/auth/origins.ts`).

---

## 6. Verificar que está tudo bem

```bash
pnpm typecheck     # TypeScript
pnpm lint          # Biome (lint + formatação)
pnpm test          # testes unitários (Vitest)
pnpm test:e2e      # end-to-end (Playwright)
```

O Playwright arranca o dev server sozinho em **http://localhost:3000** e espera por `/api/health`. Se estiveres a usar outra porta:

```bash
PLAYWRIGHT_BASE_URL=http://localhost:3001 pnpm test:e2e
```

---

## 7. Comandos do dia a dia

| Comando | Para quê |
|---|---|
| `pnpm dev` | servidor de desenvolvimento (hot reload) |
| `pnpm local:up` | setup completo local: BD + MailDev + migrações + seed + build + start |
| `pnpm build` / `pnpm start` | build e servir em modo produção (standalone) |
| `pnpm db:studio` | explorar a BD no browser |
| `pnpm db:generate` | regenerar o cliente Prisma (depois de mexer no schema) |
| `pnpm db:migrate` | nova migração depois de alterar `prisma/schema.prisma` |
| `pnpm db:seed` | recarregar o catálogo inicial |
| `pnpm check` | Biome a corrigir o que puder |
| `pnpm format` | formatar com Biome |

---

## 8. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `Configuração de ambiente inválida` ao arrancar | `BETTER_AUTH_SECRET` com menos de 32 caracteres | `openssl rand -base64 32` e voltar a colar no `.env` |
| `ECONNREFUSED 127.0.0.1:5433` | PostgreSQL não está a correr | `docker compose up -d db` e confirmar `docker compose ps` |
| `Cannot find module '@/generated/prisma/...'` | Cliente Prisma não gerado | `pnpm db:generate` |
| `The table ... does not exist` | Migrações não aplicadas | `pnpm db:migrate` (ou `pnpm db:deploy`) |
| `/api/health` devolve 503 | App viva, BD em baixo ou `DATABASE_URL` errada | Ver `docker compose ps` e o `.env` |
| Login não pega / redireciona para o sítio errado | `BETTER_AUTH_URL` não bate com a porta onde corres | Alinhar `.env` com `PORT` |
| `pnpm test:e2e` fica em timeout à espera de `/api/health` | Porta 3000 ocupada: o `next dev` subiu noutra porta | Libertar a 3000 ou usar `PLAYWRIGHT_BASE_URL` |
| Erro 500 numa página, sem detalhe no browser | O detalhe está no servidor | Ler o terminal do `pnpm dev` |

### Recomeçar do zero

```bash
docker compose down -v    # ⚠️ apaga os dados da BD local
docker compose up -d db
pnpm db:migrate
pnpm db:seed
```

---

## 9. Rotas úteis

| Rota | Descrição |
|---|---|
| `/[locale]` | entrada da app; redireciona para login ou empresa (`pt`, `en`) |
| `/[locale]/sign-in`, `/[locale]/sign-up` | autenticação |
| `/[locale]/onboarding` | criação da empresa após o registo |
| `/[locale]/discover` | ofertas e necessidades de outras empresas |
| `/[locale]/company` | perfil da empresa |
| `/[locale]/company/offers` | gerir ofertas de capacidade |
| `/[locale]/company/needs` | gerir necessidades |
| `/[locale]/company/team` | equipa e convites |
| `/[locale]/account` | conta, segurança, privacidade |
| `/api/health` | health check |

---

## Relacionados

- [README do projeto](../README.md) — visão geral e comandos
- [02 — Stack](./02-stack.md) — tecnologias e justificações
- [04 — Princípios de implementação](./04-principios-implementacao.md) — convenções de código
- [11 — Planeamento](./11-planeamento.md) — em que fase estamos
