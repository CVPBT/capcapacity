# 17b — Resultados do PoC local de vector search

> **Data da execução:** 2026-11-22. **Âmbito:** Workstream B (Fase 1 local, variante PC fraco).
> **Estado:** pipeline e medições técnicas **executados**; avaliação de relevância **não executada** por falta de julgamentos humanos. Nenhum número de nDCG/recall/MRR foi inventado.
> **Decisão:** **provisória** — manter a pesquisa lexical como default e o vector atrás das flags. O [ADR 0001](./adr/0001-vector-search.md) continua `proposed`.

---

## 1. Resumo

| Pergunta | Resposta medida |
|---|---|
| O pipeline local corre de ponta a ponta? | **Sim.** 500 listagens enfileiradas e embedadas, 0 falhas, 100% de cobertura. |
| O modelo local é viável em CPU? | **Sim.** `multilingual-e5-small` @384, ONNX `q8`; ~563 MB RSS e ~17 ms/query após carregar. |
| A latência cabe no alvo local (p95 ≤ 300 ms)? | **Sim.** Híbrido p95 ≈ 24 ms; lexical ≈ 16 ms; vector-only ≈ 15 ms. |
| O híbrido bate o lexical em relevância? | **N/A.** Não há julgamentos humanos; nDCG@10, recall@10 e MRR ficam N/A. |
| Há PII nos embeddings? | **Não detetada.** Allowlist + redação + testes; nenhum texto é guardado na tabela. |
| O isolamento por organização funciona? | **Sim.** Teste de integração com duas organizações e scope privado. |
| O rollback por flag funciona? | **Sim.** `SEARCH_VECTOR_ENABLED=false` não cria jobs; `SEARCH_HYBRID_ENABLED=false` devolve lexical. |

**Conclusão provisória:** a arquitetura (pgvector exato + outbox Postgres + RRF) está validada tecnicamente e cabe no orçamento de latência local. A decisão de manter o vetor em produção **não pode ser tomada** até o golden set ser julgado. O risco observado é o híbrido deslocar resultados lexicais fortes em consultas de código/número (ver §6).

---

## 2. Ambiente

| Item | Valor |
|---|---|
| Data/hora | 2026-11-22, ~19:29 UTC |
| Node.js | v26.13.0 |
| PostgreSQL | 18.7 (`pgvector/pgvector:pg18`) |
| Extensões | `vector` 0.8.7, `unaccent` 1.1, `pg_trgm` 1.6 |
| Base de dados | `capcapacity_ws2` (isolada, local) |
| Modelo | `Xenova/multilingual-e5-small`, ONNX `q8`, CPU |
| Dimensões | 384 |
| Prefixos | `query: ` / `passage: ` |
| Provider | `local` (`EMBEDDING_PROVIDER=local`) |
| Custo de API | **$0** |

O modelo é carregado por `dynamic import` na primeira inferência; o build e o arranque da app não descarregam o modelo.

---

## 3. Corpus e cobertura

O corpus do PoC é **sintético/de demonstração**, não dados reais de clientes:

- `prisma/seed-mockups.ts`: 43 ofertas + 24 necessidades (42/24 ativas);
- clonagem controlada no PostgreSQL local para atingir **250 ofertas + 250 necessidades ativas** (500 listagens), com títulos marcados `— lote N`;
- nenhuma PII foi inserida para o PoC; os testes de PII usam texto sintético.

Isto permite medir throughput, cobertura e latência, mas **não** representatividade de relevância. As consultas do golden set que não têm corpus correspondente ficam sem julgamentos e são excluídas do recall (ver `docs/eval/README.md`).

### Backfill (`scripts/backfill-embeddings.ts`)

Comando real:

```bash
pnpm tsx scripts/backfill-embeddings.ts \
  --limit 500 --batch 8 --model multilingual-e5-small --max-usd 0 \
  --report docs/eval/backfill-report.json
```

| Métrica | Resultado |
|---|---:|
| Listagens selecionadas | 500 (250 ofertas + 250 necessidades) |
| Jobs enfileirados | 500 |
| Jobs `DONE` | 500 |
| Jobs `FAILED` | 0 |
| Jobs `CANCELLED` | 1 (job obsoleto de teste de integração, fora do corpus) |
| Tempo total | **55,2 s** |
| Tokens estimados | 32 632 |
| Custo estimado | **$0,00** |
| Cobertura ofertas | **250/250 (100%)** |
| Cobertura necessidades | **250/250 (100%)** |
| Reexecução | idempotente: hash igual não cria job; upsert por `(listingId, model)` |

Extrapolação linear (E): 1 000 listagens ≈ 110 s; 10 000 ≈ 18 min, dentro da hipótese H5 (<15 min para 1k; o alvo de 10k é uma estimativa, não medida).

### Modelo local

| Métrica | Resultado |
|---|---:|
| Carregamento + primeira query (cache de disco) | 5,6 s |
| 20 queries locais | 335 ms (~17 ms/query) |
| RSS após carregar o modelo | ~563 MB |
| Heap usado | ~191 MB |
| Dimensão validada | 384, norma 1 |

Isto cumpre o critério A15 (<2 GB RAM) e o alvo de latência local.

---

## 4. Avaliação de relevância

Golden set: `docs/eval/golden-set.v1.json`, **40 consultas**, 5 por classe (`synonym`, `typo_accent`, `code`, `number_unit`, `negation`, `intent`, `cross_lingual`, `category`).

**Julgamentos humanos: 0.** Por isso:

- `nDCG@10`, `recall@10` e `MRR` = **N/A** em todos os sistemas;
- não há IC bootstrap de relevância (o harness calcula-o quando houver julgamentos);
- o resultado é **provisório**, não “aprovado”.

Comando real:

```bash
pnpm tsx scripts/eval-search.ts \
  --queries docs/eval/golden-set.v1.json \
  --systems lexical,vector,hybrid \
  --model multilingual-e5-small --k 10 --repeats 3 \
  --csv docs/eval/poc-run.csv --json-out docs/eval/poc-run.json
```

### 4.1 Resultado global (40 consultas, ofertas `ACTIVE`)

| Sistema | nDCG@10 | Recall@10 | MRR | Zero-result | p50 | p95 | n |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lexical (baseline independente) | N/A | N/A | N/A | **90,0%** | 12,2 ms | 15,5 ms | 40 (120 amostras) |
| Vector-only (exato) | N/A | N/A | N/A | **0,0%** | 9,7 ms | 14,6 ms | 40 (120 amostras) |
| Híbrido RRF k=60 | N/A | N/A | N/A | **0,0%** | 18,0 ms | 23,8 ms | 40 (120 amostras) |

Notas:

- “Lexical” aqui é o **baseline independente do harness** (FTS pt-PT + `unaccent` + trigram do título), não o serviço final do Workstream A; este terá sinónimos e ranking adicionais.
- O vector-only devolve sempre 10 resultados porque a pesquisa exata não aplica threshold de similaridade. Zero-result baixo **não** significa relevância: sem julgamentos, resultados próximos podem ser irrelevantes.
- O zero-result lexical de 90% reflete o corpus sintético pobre em vocabulário (ex.: “armazém frigorífico” não existe literalmente; há “armazém … temperatura controlada”). É exatamente o caso que o vector pode cobrir, mas falta julgamento para o provar.

### 4.2 Zero-result por classe

| Classe | Lexical | Vector | Híbrido |
|---|---:|---:|---:|
| `synonym` | 5/5 | 0/5 | 0/5 |
| `typo_accent` | 5/5 | 0/5 | 0/5 |
| `code` | 5/5 | 0/5 | 0/5 |
| `number_unit` | 3/5 | 0/5 | 0/5 |
| `negation` | 5/5 | 0/5 | 0/5 |
| `intent` | 4/5 | 0/5 | 0/5 |
| `cross_lingual` | 5/5 | 0/5 | 0/5 |
| `category` | 4/5 | 0/5 | 0/5 |

A tabela mede **cobertura**, não qualidade. Uma consulta com 10 resultados pode ter 0 relevantes.

### 4.3 Observação de fusão

Nas 4 consultas em que o lexical devolveu resultados, o híbrido incluiu:

| Consulta | Top-10 lexical | Top-10 híbrido | IDs lexicais no top-10 híbrido |
|---|---:|---:|---:|
| `empilhador eléctrico 2 toneladas` | 3 | 10 | 3/3 |
| `500 m2 armazém` | 10 | 10 | 5/10 |
| `torno CNC séries pequenas` | 1 | 10 | 1/1 |
| `pintura industrial` | 1 | 10 | 1/1 |

Em `500 m2 armazém`, metade do top-10 lexical foi deslocada por candidatos vectoriais. Sem julgamentos não se sabe se é melhoria ou regressão; é o risco H2/H3 a validar. Para códigos e números, o lexical deve dominar e o híbrido precisa de query understanding/boost antes de produção.

---

## 5. Pesquisa vetorial e plano

- Índice: **exato** (`ORDER BY embedding::vector(384) <=> query::vector(384)`), sem HNSW, como recomendado a 500–10 000 listagens.
- Filtros (`status='ACTIVE'`, `categoryId`, `organizationId`) ficam **dentro do CTE**.
- Projeção pública: `id`, título, descrição, categoria, organização (nome/slug), localização, atributos públicos e `createdAt`; **nunca** `embedding`, contactos ou metadata.

`EXPLAIN (ANALYZE, BUFFERS)` com 250 vetores de ofertas:

```text
Limit (actual rows=10)
  InitPlan 1 -> Seq Scan on offer_embeddings (actual rows=1)
  Sort (top-N heapsort, 25 kB)
    Hash Join
      Seq Scan on offer_embeddings e (actual rows=250)
        Filter: model='multilingual-e5-small' AND dimensions=384
      Hash -> Seq Scan on offers o (actual rows=250)
        Filter: status='ACTIVE' (1 removida)
Buffers: shared hit=90
Planning Time: 5.698 ms
Execution Time: 4.887 ms
```

O `Seq Scan` é esperado e aceitável nesta escala; o recall é perfeito. Não se cria HNSW antes de medir necessidade.

---

## 6. Segurança, PII e isolamento

| Controlo | Evidência |
|---|---|
| Allowlist de texto | `src/server/modules/embeddings/text.ts`: título, descrição, categoria e chaves de atributos públicas. Chaves desconhecidas/objetos aninhados são ignorados. |
| Redação de PII | Regex para email, telefone (PT/internacional), NIF/NIPC, IBAN e sequências de 9 dígitos. Testes unitários confirmam que os valores não aparecem no texto. |
| `contentHash` | SHA-256 de `template + model + modelRevision + texto normalizado`; muda com conteúdo/modelo/revisão e é estável com espaços equivalentes. |
| Embedding não exposto | O Prisma não lê `Unsupported("vector")`; a pesquisa projeta uma lista fechada de campos. Teste de integração verifica ausência de `embedding`/`metadata`/contactos. |
| Erros sem PII | `lastError` é redigido e truncado a 1 000 caracteres; teste com email/telefone no erro confirma `[email]`/`[telefone]`. |
| Isolamento | `vectorSearch({ scope: "organization", organizationId })` filtra no CTE; sem `organizationId` lança erro. Teste com duas organizações confirma que A não vê B; público só vê `ACTIVE`. |
| Só `ACTIVE` | `listing.status='ACTIVE'` dentro do CTE; um `DRAFT` com embedding inserido manualmente não aparece. |
| Cascata | `ON DELETE CASCADE` em `offer_embeddings`/`need_embeddings`; teste apaga a oferta e confirma 0 linhas. Jobs são limpos/cancelados pelo worker e pela operação. |
| Sem PII armazenada | A tabela guarda apenas vetor + metadados; o texto fonte não é persistido pelo pipeline de embeddings. |

---

## 7. Rollback e operação

### Flags

```bash
# rollback imediato para lexical (sem migração destrutiva)
SEARCH_HYBRID_ENABLED=false
SEARCH_VECTOR_ENABLED=false
```

- Com `SEARCH_VECTOR_ENABLED=false`, create/update/archive **não** criam jobs (teste de integração).
- Com `SEARCH_HYBRID_ENABLED=false`, `hybridSearch` devolve o resultado lexical (teste unitário).
- Parar o worker deixa jobs `PENDING`; não há perda de dados.
- Voltar a ligar as flags retoma os jobs pendentes; o backfill é idempotente.

### Remover a funcionalidade

As tabelas são aditivas e não tocam no domínio:

```sql
DROP TABLE IF EXISTS "embedding_jobs";
DROP TABLE IF EXISTS "offer_embeddings";
DROP TABLE IF EXISTS "need_embeddings";
DROP TYPE IF EXISTS "embedding_job_status";
```

O domínio (`offers`/`needs`) fica intacto. Re-embedding é sempre possível a partir do texto fonte.

### Re-embedding por modelo

1. Enfileirar com o novo `EMBEDDING_MODEL`/`EMBEDDING_MODEL_REVISION` (novo `model` na tabela; sem misturar no mesmo filtro).
2. Correr o worker/backfill e avaliar offline.
3. Trocar `SEARCH_VECTOR_MODEL`/configuração ativa só depois da avaliação.
4. Manter o modelo antigo para rollback e apagar após a janela acordada.

O `model` faz parte do filtro de pesquisa e do `contentHash`; vetores de modelos diferentes nunca são comparados.

---

## 8. Decisão e próximos passos

**Decisão provisória:** manter a Fase 1 local implementada atrás de flags, **sem promover a default**. O ADR 0001 permanece `proposed`.

Para fechar o PoC:

1. Julgar as 40 consultas (ou 60 na versão completa) com o protocolo de `docs/eval/README.md`.
2. Correr o harness com julgamentos e comparar nDCG@10/recall/MRR por classe, com IC bootstrap.
3. Só promover se: nDCG@10 ≥ 0,65 **ou** +10% vs lexical; recall@10 ≥ 0,80; zero-result ≤ 2%; nenhuma classe regride > 5%; p95 ≤ 300 ms local.
4. Se falhar, manter lexical e reavaliar apenas o caso B (recall no matching) num piloto separado.
5. Integrar o `hybridSearch` no `search.listings` do Workstream A e repetir a avaliação com o lexical final (sinónimos/ranking), não apenas com o baseline do harness.

### Limitações declaradas

- Corpus sintético, não dados reais; não representa o catálogo de produção.
- Sem julgamentos humanos, não há conclusão de relevância.
- O baseline lexical do harness é mínimo (FTS + trigram), não o serviço final do Workstream A.
- A latência foi medida numa máquina de desenvolvimento partilhada, com o modelo e a base quentes; a primeira execução (modelo frio) também ficou dentro do alvo, mas não é um SLA.
- A avaliação usou apenas ofertas; a pesquisa de necessidades é suportada pelo código mas não foi pontuada no golden set.

---

## 9. Integração com o Workstream A

O contrato foi desenhado para o router `search` continuar a pertencer ao Workstream A. O módulo de vector **não importa** o serviço lexical nem o router.

### Assinatura

```ts
import { hybridSearch } from "@/server/modules/search/hybrid";

const result = await hybridSearch({
  db,
  kind: input.kind,              // "offer" | "need"
  query: input.q,
  limit: input.limit,
  categoryId: input.categoryId,
  organizationId: input.organizationId, // só em pesquisa privada
  scope: input.organizationId ? "organization" : "public",
  model: config.model,           // EMBEDDING_MODEL
  dimensions: config.dimensions, // EMBEDDING_DIMENSIONS
  provider: getEmbeddingProvider(config),
  lexicalSearch: async ({ kind, query, limit, categoryId }) => {
    // A função do Workstream A pode devolver um array ou `{ items }`.
    return searchListings({ kind, query, limit, categoryId });
  },
});

// result.items: candidatos com rrfScore/lexicalRank/vectorRank
// result.system: "lexical" | "hybrid"
// result.degraded / result.degradedReason: fallback observável
```

- A projeção dos itens lexicais é responsabilidade do Workstream A; o híbrido não acrescenta campos privados, mas também não remove campos que A já devolveu.
- Sem `organizationId`, o scope é público (cross-tenant por desenho, só `ACTIVE`).
- Com `organizationId` e `scope="organization"`, o filtro é aplicado no CTE vetorial; sem `organizationId` a função lança erro.

### Migração, flags e conflitos

| Item | Valor |
|---|---|
| Migração | `prisma/migrations/20261122191401_vector_search` (aditiva) |
| Tabelas | `offer_embeddings`, `need_embeddings`, `embedding_jobs` |
| Env | `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_MODEL_REVISION`, `EMBEDDING_DIMENSIONS`, `EMBEDDING_LOCAL_MODEL_ID`, `EMBEDDING_TIMEOUT_MS`, `EMBEDDING_LOAD_TIMEOUT_MS`, `SEARCH_VECTOR_ENABLED`, `SEARCH_HYBRID_ENABLED` |
| Schema | relações inversas `Offer.embeddings`/`Need.embeddings`; nenhuma coluna de domínio alterada |
| Serviços | hunks de enqueue em `offers/service.ts` e `needs/service.ts` (create/update/archive) |
| Dependência | `@huggingface/transformers` + `allowBuilds` em `pnpm-workspace.yaml` |

**Nota de build (E/main agent):** o provider local usa `await import("@huggingface/transformers")` para não descarregar o modelo no build. Se o Next tentar empacotar o `onnxruntime-node` nativo, adicionar `@huggingface/transformers` (e/ou `onnxruntime-node`) a `serverExternalPackages` no `next.config.ts` — ficheiro do Workstream E, por isso não foi alterado aqui. Alternativa operacional: correr a inferência de queries num processo de serving local; o pipeline de jobs já é um processo separado.

**Conflitos esperados:** `prisma/schema.prisma` (relações), `offers/service.ts`/`needs/service.ts` (hunks de escrita), `package.json`/`pnpm-lock.yaml`/`pnpm-workspace.yaml`, `.env.example`. O Workstream A pode criar `src/server/modules/search/service.ts` e o router; este worktree não lhes toca.
