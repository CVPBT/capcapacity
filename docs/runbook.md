# Runbook de produção — CapCapacity

> **Âmbito:** operação da app na **Vercel** com **PostgreSQL gerido (Supabase)**. Cobre deploy, migrações, rollback, observabilidade, backups/restauro e staging.
>
> **Dono:** Plataforma/SRE (a definir nominalmente). **Última revisão:** 2026-12-11. **Rever a cada release relevante ou, no máximo, trimestralmente.**

Este runbook assume as decisões [D13/D33](./12-decisoes-abertas.md#d13-plataforma-de-alojamento): **Vercel para a app + PostgreSQL gerido**, sem contentores da app em produção. O `docker-compose.yml` existe apenas para PostgreSQL e MailDev locais. Não cobre Kubernetes nem self-hosting.

---

## 1. Checklist rápido de release

1. CI verde no commit a publicar (`quality`, `integration`, `e2e`).
2. Backup/PITR confirmado antes de migrações destrutivas.
3. Migrações revistas (`prisma migrate status`) e aplicadas com `prisma migrate deploy` — **nunca** `db push`.
4. Deploy da Vercel a partir de `main` (ou promoção de um preview).
5. Validar `/api/health/ready` e fazer smoke test: `/pt`, login, mercado, publicar e contacto numa correspondência.
6. Registar release (commit, migrações aplicadas, responsável).
7. Confirmar que não ficaram preview deployments com acesso indevido.

**Nunca** usar `prisma db push` em produção. `db push` não tem histórico de migrações nem rollback auditável.

---

## 2. Topologia de produção

```
Internet
  │ HTTPS (TLS terminado na Vercel)
  ▼
Vercel
  ├── projeto `capcapacity`  → app.capcapacity.tech
  └── projeto `public`       → www.capcapacity.tech
        │
        ▼
  PostgreSQL gerido (Supabase)
  backups + PITR, TLS, rede privada
```

- A app é servida pela Vercel (runtime Node/serverless); não há contentor da app, reverse proxy próprio nem `docker run`.
- O site institucional é um projeto separado (`capcapacity-site`, projeto Vercel `public`). A app autenticada não serve a landing.
- A app é stateless; o cache do Next é gerido pela Vercel e pode ser invalidado num novo deploy.
- Segredos vivem nas *Environment Variables* do projeto Vercel, por ambiente (Production/Preview/Development).

---

## 3. Configuração e segredos

### 3.1 Variáveis obrigatórias

| Variável | Uso | Notas |
|---|---|---|
| `DATABASE_URL` | App (pooling) | Com TLS em produção; credenciais só de leitura/escrita da app |
| `DIRECT_URL` | CLI Prisma/migrações | Ligação direta; em Supabase, porta 5432 |
| `BETTER_AUTH_SECRET` | Better Auth | ≥32 caracteres; rotação invalida sessões |
| `BETTER_AUTH_URL` | URL pública da app | `https://app.capcapacity.tech` |
| `NEXT_PUBLIC_APP_URL` | URL da app autenticada | Inlined no build; **novo deploy** se mudar |
| `NEXT_PUBLIC_SITE_URL` | URL canónico do site institucional (`https://www.capcapacity.tech`) | Inlined no build; obrigatório em produção |
| `EMAIL_FROM` | Emails transacionais | Obrigatório com `resend`/`smtp` |
| `EMAIL_PROVIDER` | Provider de email | `console`, `resend` ou `smtp`; em produção o default é `resend` |
| `EMAIL_API_KEY` | Chave do Resend | Obrigatória quando `EMAIL_PROVIDER=resend` |
| `EMAIL_SMTP_HOST` / `EMAIL_SMTP_PORT` | Servidor SMTP | Ex.: MailDev local `localhost:1025`; exige host/from em produção |
| `EMAIL_SMTP_SECURE` / `EMAIL_SMTP_USER` / `EMAIL_SMTP_PASSWORD` | Autenticação SMTP | Opcionais; `SECURE=false` no MailDev |
| `SENTRY_DSN` | Error tracking opcional | Sem SDK; eventos via HTTP; não é obrigatório |
| `LOG_LEVEL` | `debug`/`info`/`warn`/`error` | Default `info`; não usar `debug` em produção |
| `APP_ENV` | `production`/`staging`/`development` | Etiqueta os eventos de erro |
| `APP_VERSION` | Tag/commit da release | Ajuda a correlacionar logs/erros |
| `ADMIN_EMAILS` | Allowlist de administração | Separada por vírgulas; falha fechada |

`src/env.ts` valida `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `NEXT_PUBLIC_SITE_URL` no arranque em produção (via `src/instrumentation.ts`), além das credenciais do provider de email ativo. O processo falha antes de aceitar tráfego se faltar alguma.

### 3.2 Regras

- Segredos distintos por ambiente; nunca reutilizar a BD de produção em staging.
- Nunca colocar segredos em variáveis `NEXT_PUBLIC_*` — chegam ao cliente.
- Não imprimir env em logs, CI ou outputs de deploy.
- Rotação: `BETTER_AUTH_SECRET` (força novo login), password da BD, `EMAIL_API_KEY`, `SENTRY_DSN`. Registar data e responsável.
- Alterar uma variável `NEXT_PUBLIC_*` exige um novo deploy (é inlined no build).

---

## 4. Deploy na Vercel

### 4.1 Fluxo normal

1. Abrir PR para `main`; a Vercel cria um **Preview Deployment**.
2. Validar o preview: login, mercado, publicação, correspondências e health.
3. Correr os checks locais/CI (`pnpm verify`, `pnpm test:e2e` quando aplicável).
4. Merge em `main`; a Vercel promove automaticamente para **Production**.
5. Confirmar o deployment de produção e executar a verificação pós-deploy (§5).

Configuração do projeto Vercel:

- Framework: Next.js.
- Install: `pnpm install --frozen-lockfile`.
- Build: `pnpm build`.
- Node: 24+ (alinhar com `.nvmrc`).
- Root directory: raiz do repositório.

### 4.2 Migrações

As migrações são **forward-only** e têm de ser compatíveis com a versão anterior da app (expand → migrate → contract). O workflow [`Supabase migrations`](../.github/workflows/migrate-supabase.yml) aplica migrações pendentes em `main` quando `prisma/migrations/**` ou `prisma/schema.prisma` mudam.

Manual, quando necessário:

```bash
export DIRECT_URL="postgresql://...:5432/postgres?sslmode=require"
pnpm install --frozen-lockfile
pnpm db:deploy
```

- `DIRECT_URL` é usado apenas pelas migrações (não pelo runtime).
- Para migrações destrutivas ou com locks longos, aplicar **antes** do merge/deploy e manter a app anterior compatível.
- Se o workflow e o deploy da Vercel arrancarem em paralelo, a app tem de tolerar o schema antigo durante a janela de transição.

### 4.3 Promover e fazer rollback

- **Promover um preview:** Vercel → projeto `capcapacity` → *Deployments* → escolher o deployment → *Promote to Production*.
- **Rollback:** Vercel → *Deployments* → deployment anterior → *Instant Rollback* (ou *Promote to Production*).
- O rollback da app não reverte migrações. Se a migração for incompatível com a versão anterior, seguir §6.3.

---

## 5. Verificação pós-deploy

```bash
curl -fsS https://app.capcapacity.tech/api/health/live
curl -fsS https://app.capcapacity.tech/api/health/ready
curl -fsS https://app.capcapacity.tech/api/health

# Cabeçalhos (produção)
curl -sI https://app.capcapacity.tech/pt | grep -Ei \
  'content-security-policy|strict-transport-security|x-content-type-options|referrer-policy|permissions-policy|x-powered-by'
```

Esperado:

- `live`/`ready`/`health` com 200 e `checks` corretos; `ready` falha com 503 se a BD estiver inacessível.
- `x-powered-by` ausente.
- CSP presente, HSTS presente, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Logs JSON com `level`, `time`, `message` e sem contactos/tokens.
- Smoke funcional: login, mercado, publicação e correspondências.

---

## 6. Migrações e rollback

### 6.1 Política de migrações

- `prisma migrate deploy` é o **único** mecanismo em produção. Proibido `db push`.
- Migrações são **forward-only**: não há `migrate down`. Preferir migrações aditivas e compatíveis com a versão anterior da app (expand → migrate → contract).
- Evitar locks longos: criar índices com `CREATE INDEX CONCURRENTLY` quando o volume justificar (fora de transação; migração manual coordenada).
- Antes de `DROP`/`ALTER` destrutivo: backup verificado + janela + plano de restauro.
- Nunca editar uma migração já aplicada; criar uma nova.

### 6.2 Rollback da app

Se a nova versão falhar e o schema continuar compatível, usar o **Instant Rollback** da Vercel para o deployment anterior. Não é necessário reconstruir nada.

Se o problema estiver numa variável de ambiente, corrigir no projeto Vercel e fazer **Redeploy** (as `NEXT_PUBLIC_*` exigem novo build).

### 6.3 Rollback de base de dados

Só quando a migração é incompatível com a app anterior (situação a evitar por desenho):

1. Colocar a app em manutenção ou aceitar indisponibilidade curta.
2. Criar uma BD de restauro a partir do backup/PITR imediatamente anterior à migração (Supabase → *Database* → *Backups* / *Point in Time Recovery*).
3. Validar contagens e `_prisma_migrations`.
4. Apontar `DATABASE_URL`/`DIRECT_URL` para a BD restaurada (novo host/BD; nunca sobrepor produção sem validação).
5. Fazer rollback da app na Vercel para o deployment anterior; confirmar `/api/health/ready` e smoke tests.
6. Registar incidente, causa e migração problemática; corrigir com nova migração.

**Decisão:** o rollback padrão é de aplicação. O rollback de BD é exceção e exige restauro validado — não se faz “down migration” à pressa em produção.

---

## 7. Backups e restauro

### 7.1 PostgreSQL gerido (Supabase)

Confirmar no painel/plano:

| Item | Expectativa |
|---|---|
| Backups automáticos | Diários, encriptados em repouso, na mesma região |
| PITR | Ativo, granularidade ≤ 5 min, retenção ≥ 7 dias |
| Retenção | Diária 14 dias; semanal 8 semanas; mensal 12 meses (ajustar a custo/legal) |
| RPO | ≤ 24 h sem PITR; ≤ 5 min com PITR |
| RTO | ≤ 4 h para restauro completo |
| Acesso | Rede privada, TLS, credenciais separadas por ambiente |
| Restauro | Suportado para nova instância/BD, não destrutivo |
| Dono | Plataforma/SRE; alerta se o backup falhar |

O fornecedor deve notificar falhas de backup. O runbook não substitui a verificação do painel/API do fornecedor.

### 7.2 PostgreSQL auto-alojado

Se a BD sair da Supabase, agendar `pg_dump` diário (cron/systemd timer), com retenção e cópia fora do servidor:

```bash
set -euo pipefail
BACKUP_DIR=/var/backups/capcapacity
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

pg_dump \
  --format=custom \
  --no-owner \
  --no-acl \
  --dbname="$DATABASE_URL" \
  --file="$BACKUP_DIR/capcapacity-$STAMP.dump"

pg_restore --list "$BACKUP_DIR/capcapacity-$STAMP.dump" >/dev/null
find "$BACKUP_DIR" -name 'capcapacity-*.dump' -mtime +14 -delete
```

- Encriptar e enviar para storage externo (S3/compatível) com versionamento.
- Testar o restauro trimestralmente (§7.3) e registar data/resultado.
- A cópia local não conta como backup.

### 7.3 Teste de restauro (trimestral)

Nunca testar sobre produção. Criar uma BD temporária:

```bash
createdb -h "$RESTORE_HOST" -U "$RESTORE_USER" capcapacity_restore
pg_restore \
  --clean --if-exists \
  --no-owner --no-acl \
  --dbname="postgresql://$RESTORE_USER:$RESTORE_PASSWORD@$RESTORE_HOST/capcapacity_restore" \
  /var/backups/capcapacity/capcapacity-20260101T000000Z.dump

psql "postgresql://.../capcapacity_restore" <<'SQL'
SELECT count(*) FROM _prisma_migrations;
SELECT count(*) FROM organization;
SELECT count(*) FROM offer;
SELECT count(*) FROM need;
SQL
```

Depois:

1. Arrancar a app contra a BD restaurada (preview deployment isolado).
2. `pnpm db:deploy` (deve dizer “No pending migrations”).
3. Smoke: login, mercado, detalhe e correspondência.
4. Registar duração, contagens e problemas no histórico de operações.
5. Destruir a BD de teste.

Se o restauro falhar, abrir incidente e rever retenção/procedimento antes do próximo release.

---

## 8. Observabilidade

### 8.1 Health endpoints

| Endpoint | Verifica | Uso | Falha |
|---|---|---|---|
| `/api/health/live` | Processo responde | Liveness / monitorização | 503 (processo degradado) |
| `/api/health/ready` | Processo + `SELECT 1` na BD (timeout 3 s) | Readiness/tráfego | 503 se BD inacessível |
| `/api/health` | Igual a readiness (contrato legado/Playwright) | Monitorização simples | 503 |

Contrato: `{ status: "ok" | "degraded", checks: { ... }, timestamp, durationMs }`. Nunca inclui mensagens de erro, stacks ou credenciais. `Cache-Control: no-store`.

### 8.2 Logs

- Uma linha JSON por evento: `level`, `time`, `message`, contexto e `requestId` quando disponível.
- `LOG_LEVEL` controla o mínimo (`info` em produção).
- Chaves como `email`, `phone`, `password`, `token`, `authorization`, `cookie`, `DATABASE_URL` e `SENTRY_DSN` são redigidas; emails/tokens em strings e credenciais em URLs também.
- Nunca logar headers completos, cookies, corpos de pedido ou contactos partilhados.
- Erros não tratados passam por `onRequestError` → `errorTracker` (log + Sentry opcional). Query strings são removidas do contexto.
- Na Vercel, consultar **Observability → Logs** por deployment; filtrar por `requestId` quando disponível.

Alertas mínimos sugeridos (D14; adaptar à ferramenta):

- `/api/health/ready` ≠ 200 durante > 2 min.
- Taxa de 5xx > 1% durante 5 min.
- Latência p95 > 1 s durante 10 min.
- Erros de migração/arranque.
- Backup falhado ou atrasado > 26 h.
- Ligações à BD > 80% do limite; disco > 80%.

### 8.3 Error tracking

- Sem `SENTRY_DSN`: os erros ficam só no log estruturado (default seguro).
- Com `SENTRY_DSN`: eventos são enviados por HTTP para a API de ingestão, com timeout de 2 s e sem SDK. Falhas de envio nunca rebentam o pedido.
- `APP_ENV`/`APP_VERSION` etiquetam os eventos.
- O DSN é um segredo (contém a chave pública); não o colocar em `NEXT_PUBLIC_*` nem em logs.

---

## 9. Segurança operacional

### 9.1 Cabeçalhos e CSP

Aplicados em `next.config.ts` (`headers()`):

- `Content-Security-Policy`: `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `script-src 'self' 'unsafe-inline'` (sem `unsafe-eval` em produção), `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `connect-src 'self'` + app URL (+ WebSockets em dev), `upgrade-insecure-requests` em produção.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` em produção (sem `preload` até todos os subdomínios estarem em HTTPS).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva.
- `poweredByHeader: false`.

**Débito assumido:** `'unsafe-inline'` em `script-src`/`style-src` é necessário porque o Next injeta scripts/estilos inline e a app usa `cacheComponents`. Caminho para CSP estrita: gerar nonce no `proxy.ts`, aplicar o header por pedido e forçar renderização dinâmica das páginas afetadas (incompatível com cache estático atual); migrar gradualmente e testar hidratação. Não adicionar `'unsafe-eval'` em produção.

### 9.2 Rate limiting

Decisão [D25](./12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting): **memória por processo**, 60 mutações/min por utilizador.

Na Vercel, cada instância serverless tem o seu próprio contador. Limitações obrigatórias:

- O limite efetivo é ~N×60 e cada deploy/instância reinicia os contadores.
- Não protege ataques distribuídos; usar o **Vercel WAF** ou rate limiting por IP para `/api/auth/*`.
- Antes de confiar no limite, migrar para tabela PostgreSQL ou Redis e testar concorrência. O Better Auth aplica os seus próprios limites em produção.

### 9.3 Dependências

`pnpm audit --prod --audit-level=high` corre no CI como passo informativo. Rever achados antes de cada release:

- `shadcn` está em `dependencies` mas é uma ferramenta de desenvolvimento; os avisos atuais vêm das suas dependências (`express`, `systeminformation`) e não do runtime standalone. Ação recomendada: mover `shadcn` para `devDependencies` e atualizar (coordenação com o dono do `package.json`).
- Não ignorar vulnerabilidades críticas/altas sem registo de triagem (pacote, alcance, mitigação, prazo).

### 9.4 HTTPS e cookies

- TLS terminado na Vercel; HSTS só depois de confirmar HTTPS em todos os subdomínios.
- Cookies de sessão do Better Auth: `HttpOnly`, `Secure` em produção, `SameSite` definido pela biblioteca. Confirmar no primeiro deploy real.
- Não expor PostgreSQL à Internet; usar rede privada e TLS.

---

## 10. Staging

**Objetivo:** validar migrações, env e fluxos críticos antes de produção, sem dados reais.

- **Topologia:** projeto Vercel de staging (ou preview deployments) + projeto Supabase pequeno com a mesma versão/extension `pgvector`.
- **Build:** o mesmo commit promovido a produção; não criar um build diferente para produção.
- **Configuração:** variáveis de staging próprias; `NEXT_PUBLIC_APP_URL`/`BETTER_AUTH_URL` de staging; `BETTER_AUTH_SECRET` distinto; BD separada; provider de email em modo sandbox/console.
- **Dados:** catálogo por `pnpm db:seed`; dados de domínio sintéticos. **Nunca** copiar contactos reais de produção. Se for necessário um subconjunto, anonimizar antes de carregar.
- **Processo:** deploy em staging → `migrate deploy` → smoke E2E (`/pt`, login, publicar, correspondência, health/headers) → só depois promover o mesmo build a produção.
- **Migrações:** aplicar primeiro em staging e medir duração/locks; produção usa o mesmo `migrate deploy`.
- **Observabilidade:** mesmos logs JSON; `APP_ENV=staging`; Sentry com ambiente separado (opcional).
- **Custo/limpeza:** desligar quando não estiver em uso; reter apenas o necessário.

---

## 11. Limitações conhecidas e próximos passos

- **Rate limiting em memória:** na Vercel é por instância; migrar para PostgreSQL/Redis/WAF antes de confiar no limite.
- **Jobs longos:** a Vercel não é adequada para processos persistentes; usar cron autenticado (ex.: `/api/cron/embeddings`) ou um worker externo.
- **Migrações não são aplicadas pela app:** exigem o workflow de migrações ou `pnpm db:deploy` no pipeline.
- **CSP com `unsafe-inline`:** ver §9.1.
- **Error tracking sem SDK:** a interface HTTP cobre exceções; tracing/performance e source maps ficam para quando o SDK for adotado.
- **Alertas:** a interface existe, mas a configuração no fornecedor (D14) tem de ser feita antes do go-live.
- **Teste de restauro:** o procedimento está definido; o primeiro drill tem de ser executado e registado antes do go-live.

---

## 12. Referências

- [02 — Stack](./02-stack.md) · [10 — Segurança](./10-seguranca.md) · [12 — Decisões](./12-decisoes-abertas.md)
- [16 — Plano de execução](./16-plano-de-execucao.md) · [18 — Execução paralela](./18-execucao-paralela.md)
- [Workflow de CI](../.github/workflows/ci.yml) · [Workflow de migrações](../.github/workflows/migrate-supabase.yml)
- `src/server/platform/{logger,error-tracking,health,security-headers}.ts`
