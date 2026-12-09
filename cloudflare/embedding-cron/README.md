# Cloudflare Worker — cron de embeddings

Este Worker chama a rota protegida da Vercel a cada 5 minutos:

```
GET https://<APP_URL>/api/cron/embeddings
Authorization: Bearer <CRON_SECRET>
```

O trabalho real (claim de jobs, chamada ao modelo e escrita dos vetores) fica na
rota da Vercel. O Worker é só o agendador.

## Configuração

1. Edita `wrangler.toml` e troca `APP_URL` pelo domínio de produção da app.
2. Autentica o Wrangler:

```bash
cd cloudflare/embedding-cron
pnpm dlx wrangler login
```

3. Define o segredo (tem de ser igual ao `CRON_SECRET` da Vercel):

```bash
pnpm dlx wrangler secret put CRON_SECRET
```

4. Faz deploy:

```bash
pnpm dlx wrangler deploy
```

5. Confirma os logs:

```bash
pnpm dlx wrangler tail
```

## Teste manual

Com a app na Vercel:

```bash
curl -i \
  -H "Authorization: Bearer $CRON_SECRET" \
  "https://<APP_URL>/api/cron/embeddings"
```

Deve devolver `200` com um relatório `{ ok, provider, model, report }`.

## Variáveis na Vercel

Além das variáveis de embeddings (`EMBEDDING_*`, `CLOUDFLARE_*`), a Vercel
precisa de:

```env
CRON_SECRET=<segredo com pelo menos 16 caracteres>
SEARCH_VECTOR_ENABLED=true
MATCHING_SEMANTIC_ENABLED=true
SEARCH_HYBRID_ENABLED=false # liga só depois de validares a qualidade
```

O `CRON_SECRET` da Vercel e o segredo do Worker têm de ser exatamente iguais.
