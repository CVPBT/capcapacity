# Runbook de produção — CapCapacity

> **Âmbito:** operação do MVP numa única instância Node em contentor, com PostgreSQL gerido. Cobre build, release, migrações, rollback, observabilidade, backups/restauro e staging.
>
> **Dono:** Plataforma/SRE (a definir nominalmente antes do go-live). **Última revisão:** 2026-11-22. **Rever a cada release relevante ou, no máximo, trimestralmente.**

Este runbook assume as decisões [D13/D29/D33](./12-decisoes-abertas.md#d13-plataforma-de-alojamento): **contentor Node com `output: "standalone"` + PostgreSQL gerido**, uma instância, atrás de um reverse proxy com TLS. Não cobre Kubernetes nem múltiplas instâncias (ver §11).

---

## 1. Checklist rápido de release

1. CI verde no commit a publicar (`quality`, `integration`, `e2e`, `docker`).
2. Backup recente confirmado (ou PITR ativo) antes de migrações destrutivas.
3. Build e publicação das imagens `runner` e `migrator` com a mesma tag imutável (SHA).
4. Correr `prisma migrate deploy` como passo de release.
5. Arrancar a nova imagem e validar `/api/health/ready`.
6. Smoke test: `/pt`, login, mercado e uma mutação autenticada.
7. Registar release (tag, commit, migrações aplicadas, responsável).

**Nunca** usar `prisma db push` em produção. `db push` não tem histórico de migrações nem rollback auditável.

---

## 2. Topologia de produção

```
Internet
  │ HTTPS (TLS terminado no proxy)
  ▼
Reverse proxy / balanceador  ──►  Contentor Next.js (1 instância)
                                    │  Node 24, non-root (uid 1001)
                                    │  .next/standalone + static + public
                                    ▼
                              PostgreSQL gerido
                              (backups + PITR, TLS, rede privada)
```

- A app corre com `NODE_ENV=production`, `PORT=3000`, `HOSTNAME=0.0.0.0` dentro do contentor.
- O proxy deve terminar TLS, limitar tamanho de pedidos e aplicar rate limiting de borda (especialmente em `/api/auth/*`).
- Segredos entram por `--env-file`/gestor de segredos; **nunca** na imagem nem no repositório.
- A app é stateless; o cache do Next é local ao contentor e pode ser perdido num redeploy.

---

## 3. Configuração e segredos

### 3.1 Variáveis obrigatórias

| Variável | Uso | Notas |
|---|---|---|
| `DATABASE_URL` | App (pooling) | Com TLS em produção; credenciais só de leitura/escrita da app |
| `DIRECT_URL` | CLI Prisma/migrações | Ligação direta; em Supabase, porta 5432 |
| `BETTER_AUTH_SECRET` | Better Auth | ≥32 caracteres; rotação invalida sessões |
| `BETTER_AUTH_URL` | URL pública da app | `https://app.capcapacity.tech` |
| `NEXT_PUBLIC_APP_URL` | URL da app autenticada | Inlined no build; **reconstruir** a imagem se mudar |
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

`src/env.ts` valida `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `NEXT_PUBLIC_SITE_URL` no arranque em produção (via `src/instrumentation.ts`), além das credenciais do provider de email ativo. O processo falha antes de aceitar tráfego se faltar alguma. As restantes variáveis são lidas diretamente pelos módulos (`LOG_LEVEL`, `APP_ENV`, `SENTRY_DSN`, `APP_VERSION`).

### 3.2 Regras

- Um ficheiro/gestor de segredos por ambiente (`production.env`, `staging.env`); permissões `0600`; nunca em Git.
- Segredos distintos por ambiente; nunca reutilizar a BD de produção em staging.
- Não imprimir env em logs, CI ou outputs de deploy.
- Rotação: `BETTER_AUTH_SECRET` (força novo login), password da BD, `EMAIL_API_KEY`, `SENTRY_DSN`. Registar data e responsável.
- A imagem final não contém `.env`, chaves, `node_modules` de desenvolvimento nem o Prisma CLI; só o runtime standalone.

---

## 4. Build e publicação das imagens

Pré-requisitos: Docker BuildKit, acesso ao registry, checkout do commit a publicar.

```bash
GIT_SHA="$(git rev-parse --short HEAD)"
REGISTRY="registry.example.com/capcapacity"

# App (stage final `runner`)
docker build \
  --target runner \
  --build-arg NEXT_PUBLIC_APP_URL="https://app.capcapacity.tech" \
  --build-arg NEXT_PUBLIC_SITE_URL="https://www.capcapacity.tech" \
  -t "$REGISTRY:$GIT_SHA" .

# Migrações (stage `migrator`)
docker build \
  --target migrator \
  -t "$REGISTRY-migrator:$GIT_SHA" .

docker push "$REGISTRY:$GIT_SHA"
docker push "$REGISTRY-migrator:$GIT_SHA"
```

Notas:

- Usar tags imutáveis (SHA). `latest` não serve para rollback.
- `NEXT_PUBLIC_*` é inlined no build; uma imagem por ambiente se os valores diferirem.
- **`NEXT_PUBLIC_APP_URL` tem de coincidir com o URL público** (e com `BETTER_AUTH_URL`). O Better Auth valida a `Origin` contra esse valor; uma imagem construída para outro domínio rejeita mutações autenticadas. Em caso de dúvida, reconstruir a imagem com o build-arg correto.
- O build corre `pnpm db:generate` e `pnpm build` (Turbopack). O Tailwind v4 depende do loader `@tailwindcss/turbopack`; não compilar com `--webpack`, que gera CSS sem utilitários.
- A imagem `runner` não tem Prisma CLI; a `migrator` tem `prisma` + `prisma/` e corre `migrate deploy` no entrypoint. `RUN_MIGRATIONS=false` salta as migrações.
- A imagem de runtime recusa `RUN_MIGRATIONS=true` com uma mensagem explícita — as migrações nunca são aplicadas implicitamente pela app.

---

## 5. Deploy

### 5.1 Pré-verificações

- [ ] CI verde no SHA.
- [ ] Backup/PITR confirmado (§7) se houver migrações destrutivas.
- [ ] `prisma migrate status` revisto (migrações pendentes conhecidas).
- [ ] Janela/comunicação definida (o script atual tem alguns segundos de indisponibilidade).
- [ ] Reverse proxy saudável e a apontar para a porta correta.

### 5.2 Com o script

```bash
export ENV_FILE=/etc/capcapacity/production.env
export CONTAINER_NAME=capcapacity-app
export PORT=3000

scripts/deploy.sh "$REGISTRY:$GIT_SHA" "$REGISTRY-migrator:$GIT_SHA"
```

O script:

1. Valida `docker`, `curl` e o ficheiro de ambiente.
2. Corre `prisma migrate deploy` na imagem `migrator`.
3. Remove o contentor anterior (indisponibilidade curta; ver §11).
4. Arranca a nova imagem com `--restart unless-stopped`.
5. Espera por `/api/health/ready` (200) até `HEALTH_TIMEOUT` (default 90 s).
6. Em falha, mostra as últimas linhas do log e tenta restaurar automaticamente a imagem anterior.

Para saltar migrações (hotfix já migrado): `SKIP_MIGRATIONS=true scripts/deploy.sh ...`.

### 5.3 Deploy manual equivalente

```bash
# 1) Migrações (nunca db push)
docker run --rm \
  --env-file "$ENV_FILE" \
  -e RUN_MIGRATIONS=true \
  "$REGISTRY-migrator:$GIT_SHA"

# 2) App
docker rm -f capcapacity-app || true
docker run -d \
  --name capcapacity-app \
  --restart unless-stopped \
  --env-file "$ENV_FILE" \
  -p 127.0.0.1:3000:3000 \
  "$REGISTRY:$GIT_SHA"
```

Em ambientes com comando de release (Fly/Railway/Render), configurar o comando de release para executar a imagem `migrator` ou `prisma migrate deploy` com `DIRECT_URL`. O comando de release tem de terminar antes de a nova versão receber tráfego.

### 5.4 Verificação pós-deploy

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
- `docker inspect --format '{{.State.Health.Status}}' capcapacity-app` → `healthy`.

---

## 6. Migrações e rollback

### 6.1 Política de migrações

- `prisma migrate deploy` é o **único** mecanismo em produção. Proibido `db push`.
- Migrações são **forward-only**: não há `migrate down`. Preferir migrações aditivas e compatíveis com a versão anterior da app (expand → migrate → contract).
- Evitar locks longos: criar índices com `CREATE INDEX CONCURRENTLY` quando o volume justificar (fora de transação; migração manual coordenada).
- Antes de `DROP`/`ALTER` destrutivo: backup verificado + janela + plano de restauro.
- A imagem `migrator` usa `DIRECT_URL` (não a ligação com pooling) para evitar problemas de sessão/prepared statements.
- Nunca editar uma migração já aplicada; criar uma nova.

### 6.2 Rollback da app

Se a nova versão falhar e o schema continuar compatível:

```bash
PREVIOUS_IMAGE="$REGISTRY:$OLD_SHA" scripts/deploy.sh --rollback
```

O modo `--rollback` não corre migrações (`SKIP_MIGRATIONS=true`). Alternativa manual:

```bash
docker rm -f capcapacity-app || true
docker run -d --name capcapacity-app --restart unless-stopped \
  --env-file "$ENV_FILE" -p 127.0.0.1:3000:3000 "$REGISTRY:$OLD_SHA"
```

### 6.3 Rollback de base de dados

Só quando a migração é incompatível com a app anterior (situação a evitar por desenho):

1. Parar a app (ou colocá-la em manutenção).
2. Criar uma BD de restauro a partir do backup/PITR imediatamente anterior à migração.
3. Validar contagens e `_prisma_migrations`.
4. Apontar `DATABASE_URL`/`DIRECT_URL` para a BD restaurada (novo host/BD; nunca sobrepor produção sem validação).
5. Arrancar a imagem anterior; confirmar `/api/health/ready` e smoke tests.
6. Registar incidente, causa e migração problemática; corrigir com nova migração.

**Decisão:** o rollback padrão é de aplicação. O rollback de BD é exceção e exige restauro validado — não se faz “down migration” à pressa em produção.

---

## 7. Backups e restauro

### 7.1 PostgreSQL gerido (recomendado)

Contratar/confirmar no fornecedor:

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

Agendar `pg_dump` diário (cron/systemd timer), com retenção e cópia fora do servidor:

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

# Verificação mínima de integridade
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

1. Arrancar a app contra a BD restaurada (ambiente isolado).
2. `pnpm db:deploy` (deve dizer “No pending migrations”).
3. Smoke: login, mercado, detalhe, contacto na correspondência.
4. Registar duração, contagens e problemas no histórico de operações.
5. Destruir a BD de teste.

Se o restauro falhar, abrir incidente e rever retenção/procedimento antes do próximo release.

---

## 8. Observabilidade

### 8.1 Health endpoints

| Endpoint | Verifica | Uso | Falha |
|---|---|---|---|
| `/api/health/live` | Processo responde | Docker `HEALTHCHECK`, liveness do orquestrador | 503 (processo degradado) |
| `/api/health/ready` | Processo + `SELECT 1` na BD (timeout 3 s) | Readiness/tráfego | 503 se BD inacessível |
| `/api/health` | Igual a readiness (contrato legado/Playwright) | Monitorização simples | 503 |

Contrato: `{ status: "ok" | "degraded", checks: { ... }, timestamp, durationMs }`. Nunca inclui mensagens de erro, stacks ou credenciais. `Cache-Control: no-store`.

O Dockerfile usa `live` no healthcheck — uma falha de BD não deve reiniciar o contentor em ciclo.

### 8.2 Logs

- Uma linha JSON por evento: `level`, `time`, `message`, contexto e `requestId` quando disponível.
- `LOG_LEVEL` controla o mínimo (`info` em produção).
- Chaves como `email`, `phone`, `password`, `token`, `authorization`, `cookie`, `DATABASE_URL` e `SENTRY_DSN` são redigidas; emails/tokens em strings e credenciais em URLs também.
- Nunca logar headers completos, cookies, corpos de pedido ou contactos partilhados.
- Erros não tratados passam por `onRequestError` → `errorTracker` (log + Sentry opcional). Query strings são removidas do contexto.

Alertas mínimos sugeridos (D14; adaptar à ferramenta):

- `/api/health/ready` ≠ 200 durante > 2 min.
- Taxa de 5xx > 1% durante 5 min.
- Latência p95 > 1 s durante 10 min.
- Erros de migração/arranque (contentor em restart loop).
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

Decisão [D25](./12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting): **memória por processo**, 60 mutações/min por utilizador. Funciona para a instância única atual (D33) e não acrescenta infraestrutura.

Limitações obrigatórias:

- Com N instâncias, o limite efetivo é ~N×60 e cada deploy reinicia os contadores.
- Não protege ataques distribuídos; o proxy deve limitar por IP, sobretudo `/api/auth/*`.
- Antes de escalar horizontalmente, migrar para tabela PostgreSQL ou Redis e testar concorrência. O Better Auth aplica os seus próprios limites em produção.

### 9.3 Dependências

`pnpm audit --prod --audit-level=high` corre no CI como passo informativo. Rever achados antes de cada release:

- `shadcn` está em `dependencies` mas é uma ferramenta de desenvolvimento; os avisos atuais vêm das suas dependências (`express`, `systeminformation`) e não do runtime standalone. Ação recomendada: mover `shadcn` para `devDependencies` e atualizar (coordenação com o dono do `package.json`).
- Não ignorar vulnerabilidades críticas/altas sem registo de triagem (pacote, alcance, mitigação, prazo).

### 9.4 HTTPS e cookies

- TLS terminado no proxy; redirecionar HTTP→HTTPS; HSTS só depois de confirmar HTTPS em todos os subdomínios.
- Cookies de sessão do Better Auth: `HttpOnly`, `Secure` em produção, `SameSite` definido pela biblioteca. Confirmar no primeiro deploy real.
- Não expor PostgreSQL à Internet; usar rede privada e TLS.

---

## 10. Staging

**Objetivo:** validar migrações, env e fluxos críticos antes de produção, sem dados reais.

- **Topologia:** uma instância `runner` + PostgreSQL gerido pequeno (mesma versão/extension `pgvector`), atrás de HTTPS e acesso restrito (VPN/IP allowlist ou plataforma com auth).
- **Imagem:** o mesmo digest/tag do commit promovido; não rebuild diferente para produção.
- **Configuração:** `staging.env` próprio; `NEXT_PUBLIC_APP_URL`/`BETTER_AUTH_URL` de staging; `BETTER_AUTH_SECRET` distinto; BD separada; provider de email em modo sandbox/console.
- **Dados:** catálogo por `pnpm db:seed`; dados de domínio sintéticos. **Nunca** copiar contactos reais de produção. Se for necessário um subconjunto, anonimizar antes de carregar.
- **Processo:** deploy em staging → `migrate deploy` → smoke E2E (`/pt`, login, publicar, ver contacto na correspondência, health/headers) → só depois promover a mesma imagem a produção.
- **Migrações:** aplicar primeiro em staging e medir duração/locks; produção usa o mesmo `migrate deploy`.
- **Observabilidade:** mesmos logs JSON; `APP_ENV=staging`; Sentry com ambiente separado (opcional).
- **Custo/limpeza:** desligar quando não estiver em uso; reter apenas o necessário.

---

## 11. Limitações conhecidas e próximos passos

- **Uma instância:** rate limiting em memória e cache Next local. Para várias instâncias: rate limit em PostgreSQL/Redis, cache handler partilhado e sticky sessions se necessário.
- **Sem zero-downtime no script atual:** há uma janela curta entre parar o contentor antigo e o novo ficar saudável. Para zero-downtime, colocar dois contentores atrás do proxy e alternar (blue/green) ou usar a plataforma de deploy gerida.
- **Migrações não são aplicadas pela app:** exigem o passo de release com a imagem `migrator` (ou `pnpm db:deploy` no pipeline).
- **CSP com `unsafe-inline`:** ver §9.1.
- **Error tracking sem SDK:** a interface HTTP cobre exceções; tracing/performance e source maps ficam para quando o SDK for adotado.
- **Alertas:** a interface existe, mas a configuração no fornecedor (D14) tem de ser feita antes do go-live.
- **Teste de restauro:** o procedimento está definido; o primeiro drill tem de ser executado e registado antes do go-live.

---

## 12. Referências

- [10 — Segurança](./10-seguranca.md) · [11 — Planeamento](./11-planeamento.md#fase-7--preparação-para-produção-workstream-e) · [12 — Decisões](./12-decisoes-abertas.md)
- [16 — Plano de execução](./16-plano-de-execucao.md#10-sprint-5--preparação-para-produção-4-6-dias) · [18 — Execução paralela](./18-execucao-paralela.md#workstream-e--preparação-para-produção-sprint-5)
- `Dockerfile`, `.dockerignore`, `scripts/deploy.sh`, `src/server/platform/{logger,error-tracking,health,security-headers}.ts`
