# 28 — Reset do cenário de demonstração

> Cenário local e cenário de demonstração na Supabase. O reset apaga os dados
> existentes e recria tudo de forma determinística.

## O que o reset cria

- 24 empresas com perfil, país `PT` e contrato ativo na versão atual dos termos.
- 3 categorias: Produção CNC, Armazenagem e Equipamento.
- Market preenchido nas três categorias.
- 5 matches na necessidade principal: 100%, 85,5%, 82,7%, 75,5% e 73,8%.
- 3 negócios recebidos pendentes; 0 enviados, 0 em contacto, 0 fechados.
- Reputação da Oficina Demo: 6 avaliações, média 4,5.
- Reputação publicada para todas as empresas com publicações.
- Equipa da Oficina Demo com owner/admin/member/viewer.
- Apenas duas contas com login:
  - `demo@capcapacity.pt` / `demo12345` (owner)
  - `admin@capcapacity.tech` / `demo12345`

## Local

```bash
pnpm demo:reset
pnpm demo:verify
```

O reset local só corre contra `localhost:5433`.

## Supabase

### 1. Credenciais

Cria/Preenche um ficheiro gitignored (por omissão `.env.production`, ou usa
`DEMO_ENV_FILE`):

```env
DATABASE_URL=postgresql://...:6543/postgres?sslmode=require
DIRECT_URL=postgresql://...:5432/postgres?sslmode=require
NEXT_PUBLIC_APP_URL=https://app.capcapacity.tech
```

- `DATABASE_URL`: pooler (porta 6543) para a app/seed.
- `DIRECT_URL`: ligação direta/sessão (porta 5432) para o reset/migrações.
- Nunca commitar este ficheiro.

O wrapper acrescenta `uselibpqcompat=true` quando a URL usa `sslmode=require`,
para evitar o erro local `self-signed certificate in certificate chain` do
pooler da Supabase. Isto só afeta o processo do reset; não altera a Vercel.

### 2. Correr

```bash
pnpm demo:reset:supabase
```

O comando valida que as URLs são da Supabase, pede confirmação (`RESET`) e
corre o reset completo. Para repetir sem prompt:

```bash
DEMO_RESET_YES=1 pnpm demo:reset:supabase
```

Outro ficheiro de ambiente:

```bash
DEMO_ENV_FILE=.env.demo pnpm demo:reset:supabase
```

### 3. Avisos

- **Apaga todos os dados** da base Supabase: utilizadores, empresas,
  publicações, negócios, feedback, categorias e atributos.
- Usar apenas enquanto a base for de demonstração/pré-lançamento.
- A app em produção passa a mostrar os dados assim que o reset termina; não é
  necessário redeploy.
- O schema tem de existir. Se for uma base nova, correr primeiro
  `pnpm db:deploy`.
- A conta `admin@capcapacity.tech` só entra no backoffice se esse email estiver
  em `ADMIN_EMAILS` na Vercel.

## Migrações

O `demo:reset:supabase` aplica primeiro `pnpm db:deploy` e só depois corre o
reset/seed. Se as migrações falharem, o reset é abortado. Para uma base nova,
podes correr apenas:

```bash
pnpm db:deploy
pnpm demo:reset:supabase
```
