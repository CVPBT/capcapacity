# 26 — Embeddings na Cloudflare

> **Estado:** código implementado; credenciais e envs configuradas, flags desligadas.
> **Modelo:** `@cf/google/embeddinggemma-2`, 768 dimensões, via Cloudflare Workers AI.
> **Custo esperado:** free tier de 10.000 Neurons/dia (~65M tokens/dia); depois ~$0,0017/M tokens.
>
> **Nesta instalação** usamos um Worker proxy com binding `AI` em vez de um API token direto: a Vercel chama o Worker em `CLOUDFLARE_AI_BASE_URL` e envia o segredo do proxy em `CLOUDFLARE_API_TOKEN`. Isto evita guardar um token Cloudflare com permissões de conta na Vercel. As flags `SEARCH_VECTOR_ENABLED`, `SEARCH_HYBRID_ENABLED` e `MATCHING_SEMANTIC_ENABLED` estão `false` até à ativação.

---

## 1. Arquitetura

```
publicar/editar post
        │
        ▼
embedding_jobs (PENDING)          ← criado na transação do post
        │
        ▼
Cloudflare Worker Cron (*/5 min)
        │  GET /api/cron/embeddings
        ▼
Vercel route (CRON_SECRET)
        │  runWorkerOnce(batch 8)
        ▼
Cloudflare Worker proxy (EMBEDDING_PROXY_SECRET)
        │  binding AI
        ▼
Cloudflare Workers AI (EmbeddingGemma 2)
        │
        ▼
offer_embeddings / need_embeddings (768 dims)
```

- O post fica publicado imediatamente; o embedding é assíncrono.
- Na Vercel **Hobby** não se usa o Cron da Vercel (só corre uma vez por dia). O agendador é o Worker Cron da Cloudflare.
- O backfill inicial é uma operação única, corrida localmente ou em CI contra a base de produção.

---

## 2. Credenciais necessárias

### Opção A — token direto (setup original)

1. Ativar **Workers AI** na conta Cloudflare.
2. Criar um **API Token** com permissão de Workers AI.
3. Guardar:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN`

### Opção B — Worker proxy (setup atual)

O Worker em `cloudflare/embedding-cron` expõe um endpoint autenticado que usa
o binding `AI` e devolve o mesmo formato da API REST. Neste caso:

- `CLOUDFLARE_AI_BASE_URL` aponta para o Worker;
- `CLOUDFLARE_API_TOKEN` contém o segredo do proxy (`EMBEDDING_PROXY_SECRET`),
  não um token Cloudflare;
- não é necessário criar um API token com permissões de conta.

O Worker também tem o handler `scheduled` do cron, mas o trigger está
desligado até ativação explícita.

### Segredo do cron

Gerar uma string aleatória com pelo menos 16 caracteres:

```bash
openssl rand -hex 32
```

Esse valor é o `CRON_SECRET`, usado em dois sítios:

- variável de ambiente da Vercel;
- segredo do Worker (`wrangler secret put CRON_SECRET`).

Têm de ser exatamente iguais.

---

## 3. Variáveis na Vercel

No projeto da Vercel, configurar:

```env
EMBEDDING_PROVIDER=cloudflare
EMBEDDING_MODEL=@cf/google/embeddinggemma-2
EMBEDDING_MODEL_REVISION=cloudflare-embeddinggemma-2-2026-11
EMBEDDING_DIMENSIONS=768

CLOUDFLARE_ACCOUNT_ID=...
# Opção A: token Cloudflare direto.
# Opção B (setup atual): segredo do Worker proxy.
CLOUDFLARE_API_TOKEN=...
# Só na Opção B: URL pública do Worker.
CLOUDFLARE_AI_BASE_URL=https://capcapacity-embedding-cron.albuquerque2158.workers.dev

CRON_SECRET=...

# Rollout: manter false até o Worker/backfill estarem prontos.
SEARCH_VECTOR_ENABLED=true
SEARCH_HYBRID_ENABLED=false
MATCHING_SEMANTIC_ENABLED=true
```

Notas:

- `SEARCH_VECTOR_ENABLED=true` é o interruptor mestre para criar jobs e ler embeddings.
- `MATCHING_SEMANTIC_ENABLED=true` usa os vetores só como desempate de `rankingScore` exato.
- `SEARCH_HYBRID_ENABLED=false` no início: a pesquisa continua lexical. Liga só depois de avaliar.
- `DATABASE_URL` deve ser a ligação pooled; `DIRECT_URL` fica para migrações.

---

## 4. Variáveis locais

No `.env` local, para correr o backfill/smoke tests contra a base de produção
(ou uma cópia):

```env
EMBEDDING_PROVIDER=cloudflare
EMBEDDING_MODEL=@cf/google/embeddinggemma-2
EMBEDDING_MODEL_REVISION=cloudflare-embeddinggemma-2-2026-11
EMBEDDING_DIMENSIONS=768
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_API_TOKEN=...
CLOUDFLARE_AI_BASE_URL=https://capcapacity-embedding-cron.albuquerque2158.workers.dev
SEARCH_VECTOR_ENABLED=true
SEARCH_HYBRID_ENABLED=false
MATCHING_SEMANTIC_ENABLED=true
```

O `.env` está no `.gitignore`; não commitar credenciais.

---

## 5. Ordem de ativação

1. **Smoke test do provider** (local):

```bash
pnpm tsx scripts/smoke-embeddings.ts
```

Deve imprimir `dimensions: 768` e alguns valores do vetor.

2. **Backfill em seco**:

```bash
pnpm tsx scripts/backfill-embeddings.ts --dry-run --limit 1000
```

3. **Backfill real**:

```bash
pnpm tsx scripts/backfill-embeddings.ts --limit 1000
```

4. **Deploy da Vercel** com as variáveis acima.

5. **Deploy do Worker Cron** (secção 6).

6. **Smoke test da rota** (secção 7).

7. **Verificar um post novo**: publicar/editar um post ativo e confirmar que
   aparece um job e que o Worker o processa.

8. **Só depois**: avaliar e, se compensar, ligar `SEARCH_HYBRID_ENABLED=true`.

---

## 6. Deploy do Worker Cron

O Worker está em [`cloudflare/embedding-cron`](../cloudflare/embedding-cron).
Além do `scheduled`, expõe o proxy autenticado de embeddings usado pela
Vercel (Opção B).

O cron está deliberadamente desligado em `wrangler.toml`. Para ativar:

1. Descomentar o bloco `[triggers]` (ou configurar o schedule no dashboard).

2. Configurar os segredos e publicar:

```bash
cd cloudflare/embedding-cron
pnpm dlx wrangler login
pnpm dlx wrangler secret put CRON_SECRET
pnpm dlx wrangler secret put EMBEDDING_PROXY_SECRET
pnpm dlx wrangler deploy
```

`CLOUDFLARE_API_TOKEN` na Vercel tem de ser igual a
`EMBEDDING_PROXY_SECRET`. `CRON_SECRET` tem de ser igual nos dois lados.

3. Ver logs:

```bash
pnpm dlx wrangler tail
```

O Worker corre a cada 5 minutos (`*/5 * * * *`) e chama:

```
GET https://<APP_URL>/api/cron/embeddings
Authorization: Bearer <CRON_SECRET>
```

---

## 7. Smoke tests

### Provider

```bash
pnpm tsx scripts/smoke-embeddings.ts
```

### Rota da Vercel

```bash
curl -i \
  -H "Authorization: Bearer $CRON_SECRET" \
  "https://<APP_URL>/api/cron/embeddings"
```

Resposta esperada:

```json
{
  "ok": true,
  "provider": "cloudflare:@cf/google/embeddinggemma-2",
  "model": "@cf/google/embeddinggemma-2",
  "report": {
    "claimed": 0,
    "done": 0
  }
}
```

Com jobs pendentes, `claimed`/`done` serão maiores.

### Worker

```bash
cd cloudflare/embedding-cron
pnpm dlx wrangler tail
```

Deve aparecer `embedding-cron.ok` a cada 5 minutos.

---

## 8. Rollout do search híbrido

Estado inicial recomendado:

```env
SEARCH_VECTOR_ENABLED=true
MATCHING_SEMANTIC_ENABLED=true
SEARCH_HYBRID_ENABLED=false
```

O híbrido só deve ser ligado depois de:

- backfill concluído e com boa cobertura;
- smoke tests verdes;
- 20–50 pesquisas reais comparadas lexical vs híbrido;
- latência p95 e erros 429 aceitáveis;
- avaliação de que não piora queries exatas (materiais, capacidades, “CNC”).

Para testar, ligar `SEARCH_HYBRID_ENABLED=true` primeiro num ambiente de
preview/staging.

---

## 9. Troubleshooting

| Sintoma | Causa provável | Correção |
|---|---|---|
| `401 unauthorized` | `CRON_SECRET` diferente | Igualar Vercel e Worker |
| `500 cron-not-configured` | Falta `CRON_SECRET` na Vercel | Adicionar e redeploy |
| `400 provider-not-supported` | `EMBEDDING_PROVIDER` não é `cloudflare` | Corrigir env; modelo local não corre na Vercel |
| `500` com erro Cloudflare | Token/account/permissões ou quota | Ver logs da Vercel e Cloudflare |
| `dimensions` erradas | `EMBEDDING_DIMENSIONS` != 768 | Corrigir e reindexar |
| Vetores em falta | Backfill não correu / jobs parados | Correr backfill e ver Worker |
| Worker não dispara | `APP_URL` errado, WAF/Deployment Protection | Corrigir URL; permitir a rota |
| Pesquisa híbrida pior | Vector a diluir lexical | Voltar `SEARCH_HYBRID_ENABLED=false` |

A Vercel não faz retry de cron jobs, mas os jobs têm retries/backoff e o Worker
volta a chamar a rota a cada 5 minutos. O claim usa `FOR UPDATE SKIP LOCKED`,
por isso execuções sobrepostas são seguras.

---

## 10. Rollback

Desligar as flags:

```env
SEARCH_HYBRID_ENABLED=false
MATCHING_SEMANTIC_ENABLED=false
SEARCH_VECTOR_ENABLED=false
```

- A pesquisa volta a lexical.
- O matching volta às regras.
- Os posts continuam a funcionar.
- Os vetores existentes ficam na BD e podem ser reutilizados.

Para voltar ao modelo local, mudar `EMBEDDING_PROVIDER=local` e reindexar.

---

## 11. Ficheiros principais

| Ficheiro | Papel |
|---|---|
| `src/server/modules/embeddings/cloudflare.ts` | Provider Workers AI |
| `src/server/modules/embeddings/config.ts` | Env/modelo/dimensões |
| `src/server/modules/embeddings/worker.ts` | Claim/geração/upsert |
| `src/app/api/cron/embeddings/route.ts` | Rota protegida da Vercel |
| `cloudflare/embedding-cron/` | Worker Cron + wrangler |
| `scripts/smoke-embeddings.ts` | Smoke test do provider |
| `scripts/backfill-embeddings.ts` | Reindexação inicial |
| `scripts/embedding-worker.ts` | Worker CLI local/externo |
| `.env.example` | Variáveis de referência |
