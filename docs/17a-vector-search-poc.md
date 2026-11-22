# 17a — Plano de PoC de vector search

> Plano de execução do PoC que decide se a Fase 1 do [documento principal](./17-pesquisa-vector-search.md) avança.
> **Data:** 2026-11-19. **Estado atualizado em 2026-11-22:** pipeline local implementado e backfill de 500 listagens executado; avaliação de relevância **não executada** por falta de julgamentos. Ver [17b](./17b-poc-results.md). **Não é** implementação de produção nem autorização para abrir PR.

---

## 1. Objetivo

Responder, com números, a três perguntas:

1. A pesquisa híbrida (lexical + vector) melhora a relevância sobre a pesquisa lexical no catálogo da CapCapacity?
2. O ganho compensa a complexidade (pgvector, pipeline de embeddings, avaliação, operação)?
3. Qual é o modelo por omissão e qual o fallback local, em pt-PT?

**Hipóteses:**

| # | Hipótese | Critério |
|---|---|---|
| H1 | O lexical no servidor com `unaccent` + `pg_trgm` + sinónimos resolve a maioria dos casos. | nDCG@10 ≥ 0,60 na Fase 0. |
| H2 | O híbrido melhora consultas de intenção e cross-lingual. | +10% nDCG@10 vs lexical, sem regressão > 5% em códigos/números. |
| H3 | O vector sozinho perde em códigos, números e negação. | Vector-only < lexical nesses classes. |
| H4 | O custo de API é irrelevante face à engenharia. | Produção a 10k/50k < $50/mês; PoC < $5. |
| H5 | O pipeline assíncrono em Postgres é suficiente, sem Redis. | Backfill de 1k listagens < 15 min; sem jobs perdidos. |

### 1.1 Variante para PC fraco (recomendada para o MVP)

Se o objetivo é **vector search no MVP, sem gastar dinheiro e com hardware modesto**, não corras a versão completa deste plano. Usa esta variante:

| Item | Versão PC fraco |
|---|---|
| Modelo | `multilingual-e5-small` (384 dims, 512 tokens, 117M params, MIT) |
| Runtime | ONNX/Transformers.js quantizado (`q8`), CPU; sem GPU |
| Índice | pgvector **exato** (sem HNSW) |
| Listagens | 500 (250 ofertas + 250 necessidades) |
| Consultas | 40 |
| API | **$0** |
| Esforço | **8–12 dev-days** |
| Critério principal | híbrido +10% nDCG@10 vs lexical; p95 ≤ 600 ms |

A versão completa (1 000 listagens, 60 consultas, Cohere/BGE-M3) fica para quando houver hardware ou aprovação para API. O resto deste documento descreve a versão completa; os princípios e testes aplicam-se à variante.

---

## 2. Âmbito

**Dentro (versão completa; para PC fraco ver §1.1):**
- 1 000 listagens (500 ofertas + 500 necessidades), estratificadas pelas categorias existentes.
- 60 consultas julgadas (pt/en), com requisitos obrigatórios.
- Três sistemas: lexical, vector-only, híbrido RRF.
- Modelos: Cohere Embed 5 Pro @1024 e BGE-M3 @1024; opcionalmente OpenAI 3-large @1024. Para PC fraco: `multilingual-e5-small` @384 (ver §1.1).
- Medição de nDCG@10, recall@10, MRR, zero-result, latência p50/p95, custo.
- Testes de PII e isolamento por organização.

**Fora:**
- Matching determinístico (caso B); o PoC não altera `src/server/modules/matching/`.
- Produção, PR, rollout, migrações definitivas.
- LLM query understanding/reranking.
- Pesquisa geográfica com raio real (PostGIS).
- Multimodal.

---

## 3. Dataset

### 3.1 Listagens

- **Fonte:** base de dados de desenvolvimento/seed ou export anonimizado, com autorização.
- **Tamanho:** 1 000 listagens ativas (500/500), amostra estratificada por categoria e por tipo de atributo.
- **Texto a embedar:** `title`, `description`, `category.name` e atributos da allowlist (materials, productionType, storageType, equipmentType, certifications, capacity, temperature, availability).
- **Nunca:** contactos, emails, telefones, NIF/IBAN, notas internas, dados de utilizadores.
- **Se não houver dados reais:** usar `prisma/seed-mockups.ts` + 200 listagens sintéticas por categoria, claramente marcadas; não enviar PII para APIs.

### 3.2 Golden set

60 consultas, 3–5 relevantes por consulta quando existirem. Para a variante PC fraco, usar uma seleção estratificada de 40 (ou as primeiras 40). Tabela completa:

| # | Consulta | Lang | Classe | Requisito obrigatório (3) |
|---:|---|---|---|---|
| 1 | `armazém frigorífico` | pt | sinónimo | Armazenagem + temperatura controlada |
| 2 | `câmara frigorífica` | pt | sinónimo | Armazenagem frigorífica |
| 3 | `armazém frigorificado` | pt | sinónimo | Armazenagem frigorífica |
| 4 | `frigorífico industrial` | pt | sinónimo | Câmara/armazém frigorífico |
| 5 | `espaço refrigerado` | pt | sinónimo | Temperatura controlada |
| 6 | `cadeia de frio` | pt | sinónimo | Logística/armazenagem frigorífica |
| 7 | `logística frigorífica` | pt | sinónimo | Transporte/armazenagem a frio |
| 8 | `congelação industrial` | pt | sinónimo | Congelação/câmara negativa |
| 9 | `câmara de congelação rápida` | pt | sinónimo | Blast freezer/congelação rápida |
| 10 | `armazenagem em frio` | pt | sinónimo | Armazenagem frigorífica |
| 11 | `armazem frigorifico` | pt | gralha/acento | Armazenagem frigorífica |
| 12 | `camara frigorifica` | pt | gralha/acento | Armazenagem frigorífica |
| 13 | `produçao CNC` | pt | gralha/acento | Produção CNC |
| 14 | `maquinaçao CNC` | pt | gralha/acento | Maquinação CNC |
| 15 | `usinagem CNC` | pt-BR | variante | Maquinação CNC |
| 16 | `embalagem primaria` | pt | gralha/acento | Embalagem primária |
| 17 | `logistica de frio` | pt | gralha/acento | Logística frigorífica |
| 18 | `frigorifico` | pt | acento | Câmara/armazém frigorífico |
| 19 | `Bosch KGN56` | pt/en | código | Modelo exato |
| 20 | `KGN56VI30` | code | código | Código exato |
| 21 | `Atlas Copco GA30` | pt/en | código | Modelo exato |
| 22 | `Siemens iQ500` | pt/en | código | Modelo exato |
| 23 | `empilhador eléctrico 2 toneladas` | pt | número/unidade | Empilhador eléctrico ≥ 2 t |
| 24 | `200 paletes` | pt | número | Capacidade ≥ 200 paletes |
| 25 | `500 m2 armazém` | pt | número/unidade | Área ≥ 500 m² |
| 26 | `-18 °C` | pt | número/temperatura | Temperatura ≤ −18 °C |
| 27 | `entre -20 e -18` | pt | número/intervalo | Intervalo que inclui −20 a −18 |
| 28 | `10.000 unidades/mês` | pt | número | Capacidade ≥ 10 000/mês |
| 29 | `3 turnos` | pt | número/atributo | Disponibilidade de 3 turnos |
| 30 | `40 toneladas` | pt | número | Capacidade ≥ 40 t |
| 31 | `sem no frost` | pt | negação | `noFrost=false`/`frostFree=true` |
| 32 | `com no frost` | pt | booleano | `noFrost=true` |
| 33 | `sem certificação ISO 9001` | pt | negação/compliance | Sem ISO 9001 |
| 34 | `com certificação ISO 9001` | pt | compliance | ISO 9001 presente |
| 35 | `não quero armazém, quero produção` | pt | negação/intenção | Produção, não armazenagem |
| 36 | `sem produtos congelados` | pt | negação | Não aceita congelados |
| 37 | `preciso de capacidade para embalar 10k unidades/mês` | pt | intenção | Embalagem + volume ≥ 10k/mês |
| 38 | `quero subcontratar produção de peças em alumínio` | pt | intenção | CNC + alumínio |
| 39 | `procuro armazém perto do Porto` | pt | intenção/localização | Armazenagem + localização Porto/raio |
| 40 | `espaço para 2 contentores` | pt | intenção/número | Armazenagem ≥ 2 contentores |
| 41 | `linha de montagem` | pt | categoria | Equipamento/linha de montagem |
| 42 | `equipamento de laboratório` | pt | categoria | Equipamento de laboratório |
| 43 | `corte laser` | pt | categoria | Corte laser |
| 44 | `tratamento de superfície` | pt | categoria | Tratamento de superfície |
| 45 | `pintura industrial` | pt | categoria | Pintura industrial |
| 46 | `maquinação de aço inox` | pt | sinónimo/material | Maquinação + inox |
| 47 | `fresagem CNC 5 eixos` | pt | atributo | Fresagem + 5 eixos |
| 48 | `torno CNC séries pequenas` | pt | intenção | Torno + séries curtas |
| 49 | `co-packing` | en | negócio | Embalagem por terceiros |
| 50 | `private label` | en | negócio | Produção para marca própria |
| 51 | `cold storage portugal` | en | cross-lingual | Armazenagem frigorífica em PT |
| 52 | `warehouse space` | en | cross-lingual | Armazenagem |
| 53 | `contract manufacturing packaging` | en | cross-lingual | Produção/embalagem por contrato |
| 54 | `refrigerated warehouse` | en | cross-lingual | Armazém refrigerado |
| 55 | `I need 200 pallets of storage` | en | cross-lingual/número | ≥ 200 paletes |
| 56 | `fornecedor verificado` | pt | negócio | Selo verificado |
| 57 | `disponível em dezembro` | pt | disponibilidade | Disponível em dezembro |
| 58 | `raio 50 km de Lisboa` | pt | localização | ≤ 50 km de Lisboa |
| 59 | `armazém com cais de carga` | pt | atributo | Cais de carga |
| 60 | `capacidade ociosa` | pt | genérica | Qualquer capacidade disponível |

**Consultas sem corpus relevante** (ex.: 42, 44, 57, 58) devem ser marcadas `N/A` e excluídas do recall; servem para medir zero-result e não para “inventar” relevantes.

### 3.3 Julgamento

- Escala 0–3 (ver documento principal, §10.1).
- Julgar a união dos top 20 de lexical, vector e híbrido, **cego** ao sistema.
- 20% das consultas (12) julgadas por duas pessoas; divergências adjudicadas.
- Guardar `docs/eval/golden-set.v1.json` com: id, query, lang, class, must_have, judgments `{listingId, rel, judge}`.
- Congelar a versão antes de comparar sistemas; não ajustar consultas depois de ver resultados.

---

## 4. Tarefas e esforço

| # | Tarefa | Entregável | Dev-days (E) |
|---:|---|---|---:|
| T0 | Setup do ambiente e extensões | Postgres com pgvector, `unaccent`, `pg_trgm` | 1 |
| T1 | Golden set e julgamento | 60 consultas + julgamentos | 2 |
| T2 | Baseline lexical no servidor | Query FTS + trigram + ranking | 2 |
| T3 | Schema/migração aditiva | `offer_embeddings`, `need_embeddings`, `embedding_jobs` | 1 |
| T4 | Adapter de embeddings + cache | `EmbeddingProvider` (e5-small/BGE-M3/Cohere/OpenAI) | 1 |
| T5 | Backfill de 1k listagens | Script idempotente + relatório | 1 |
| T6 | Query híbrida + RRF | SQL + serviço + testes | 2 |
| T7 | Harness de avaliação | nDCG/recall/MRR/zero-result | 2 |
| T8 | Latência e query plan | `EXPLAIN`, p50/p95, índice | 1 |
| T9 | Segurança/PII/isolamento | Testes e checklist | 1 |
| T10 | Relatório e decisão | `17b-poc-results.md` + memo | 1 |
| | **Total** | | **15** |

**Estimativa realista:** 10–12 dev-days se T1/T2/T7 forem paralelos e se houver dados prontos; 15–18 se for preciso criar dados sintéticos e julgar tudo de raiz. **E**, não compromisso.

**Variante PC fraco:** T1 com 40 consultas, T5 com 500 listagens, T4 com `multilingual-e5-small`; total **8–12 dev-days**. O resto do plano é igual, exceto que não há API externa.

### 4.1 Ordem prática de implementação

Para não construir o pipeline antes de saber se a pesquisa melhora:

1. **FTS + trigram + sinónimos** no servidor; medir baseline com 40 consultas.
2. **`search.listings` tRPC** e ligação à UI; confirmar que pesquisa todo o catálogo, não só 48.
3. **Schema pgvector** e extensões; criar tabelas vazias.
4. **Adapter local e5-small** com prefixos `query:`/`passage:`, singleton e cache.
5. **Backfill de 500 listagens**; verificar cobertura e tempo.
6. **Query híbrida + RRF**; comparar lexical vs vector vs híbrido.
7. **Avaliação e latência**; só depois decidir se vale a pena manter.
8. **Segurança/PII/rollback**; fechar o PoC com relatório.

### 4.2 Definition of Done (MVP local)

- [ ] Pesquisa sobre todo o catálogo `ACTIVE`, com paginação.
- [ ] Acentos e gralhas resolvidos no lexical.
- [ ] Vector local gerado para 100% da amostra.
- [ ] Híbrido comparado com lexical no golden set.
- [ ] p95 ≤ 600 ms; fallback lexical testado.
- [ ] Zero PII indexada; isolamento por organização testado.
- [ ] Feature flag e rollback documentados.
- [ ] Relatório com decisão go/no-go.

---

## 5. Setup técnico

### 5.1 Postgres com pgvector

O `docker-compose.yml` atual usa `postgres:18-alpine`, que não traz pgvector. Para o PoC, usar a imagem oficial:

```bash
docker run --name capcapacity-pgvector \
  -e POSTGRES_USER=capcapacity \
  -e POSTGRES_PASSWORD=capcapacity \
  -e POSTGRES_DB=capcapacity \
  -p 5434:5432 \
  -d pgvector/pgvector:pg18
```

Depois, apontar uma base de dados de PoC (não a de desenvolvimento) para `localhost:5434` e criar as extensões:

```bash
psql "postgresql://capcapacity:capcapacity@localhost:5434/capcapacity" \
  -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS unaccent; CREATE EXTENSION IF NOT EXISTS pg_trgm;"
```

> A imagem `pgvector/pgvector:pg18` está documentada no README do pgvector (ref. 1 do documento principal). Em Supabase, confirmar que a extensão `vector` está disponível e em que schema.

### 5.2 Migração

```bash
pnpm prisma migrate dev --name vector_search_poc
```

A migração é **aditiva**; não alterar `offers`/`needs`. O SQL de referência está no documento principal, §8.2. Se o runner envolver a migração numa transação, separar os `CREATE INDEX CONCURRENTLY` num passo operacional.

### 5.3 Variáveis de ambiente (PoC)

```bash
EMBEDDING_PROVIDER=cohere          # cohere | openai | local
EMBEDDING_MODEL=embed-v5.0-pro
EMBEDDING_DIMENSIONS=1024
COHERE_API_KEY=...                 # nunca commitar
SEARCH_HYBRID_ENABLED=true
SEARCH_VECTOR_ENABLED=true
SEARCH_VECTOR_MODEL=embed-v5.0-pro
```

Para a variante PC fraco, usar:

```bash
EMBEDDING_PROVIDER=local
EMBEDDING_MODEL=multilingual-e5-small
EMBEDDING_DIMENSIONS=384
SEARCH_VECTOR_MODEL=multilingual-e5-small
```

Template do e5: `passage: {title}. {description}. Categoria: {category}. Atributos: {attributes}` para documentos e `query: {q}` para a consulta. O prefixo faz parte do `contentHash`; se mudar, re-embedar.

O adapter local deve carregar o modelo **uma vez** (singleton/worker), não por pedido. ONNX/Transformers.js quantizado (`q8`) é o ponto de partida; se o Next.js não lidar bem com o runtime, correr a inferência num processo local separado e chamar por HTTP em `localhost` (não é um microserviço de negócio, é serving de modelo).

Para BGE-M3 local, o adapter pode chamar um servidor TEI/INFINITY local; não é preciso GPU no PoC se o volume for 1k listagens, mas medir o tempo.

### 5.4 Backfill

```bash
pnpm tsx scripts/backfill-embeddings.ts \
  --limit 1000 \
  --model embed-v5.0-pro \
  --batch 32
```

Na variante PC fraco:

```bash
pnpm tsx scripts/backfill-embeddings.ts \
  --limit 500 \
  --model multilingual-e5-small \
  --batch 8

pnpm tsx scripts/eval-search.ts \
  --queries docs/eval/golden-set.v1.json \
  --systems lexical,vector,hybrid \
  --model multilingual-e5-small \
  --k 10
```

O script deve:
- calcular o `contentHash` antes de chamar o provider;
- fazer upsert idempotente;
- imprimir tokens, custo estimado, latência e erros;
- parar com orçamento excedido (`--max-usd 5`).

### 5.5 Avaliação

```bash
pnpm tsx scripts/eval-search.ts \
  --queries docs/eval/golden-set.v1.json \
  --systems lexical,vector,hybrid \
  --model embed-v5.0-pro \
  --k 10
```

O harness deve produzir:
- tabela por consulta (ranks, nDCG, recall);
- agregado por classe e global;
- intervalos de confiança bootstrap (1 000 reamostragens);
- CSV com resultados para análise.

### 5.6 Query plan

```bash
psql "$DATABASE_URL" -c "
EXPLAIN (ANALYZE, BUFFERS)
SELECT ...
"
```

Verificar:
- `Bitmap Index Scan` no GIN do FTS/trigram;
- `Index Scan` no HNSW (se existir);
- `rows removed by filter`;
- `Buffers` e `Index Searches` (PG18).

---

## 6. Testes de aceitação

| # | Teste | Critério | Como verificar |
|---:|---|---|---|
| A1 | Acento | “frigorifico” devolve “frigorífico” no top 10 | Query + golden set |
| A2 | Gralha | “armazem frigorifico” devolve armazenagem no top 10 | Golden set |
| A3 | Código exato | “KGN56” devolve o modelo no top 3, sem irrelevantes acima | Golden set |
| A4 | Número | “200 paletes” não devolve 50 paletes no top 10 | Filtro + julgamento |
| A5 | Negação | “sem no frost” exclui “com no frost” | Atributo + julgamento |
| A6 | Cross-lingual | “cold storage” devolve armazenagem frigorífica | Golden set |
| A7 | Zero-result | Gibberish devolve estado vazio, não resultados aleatórios | UI/API |
| A8 | Isolamento | Org A não vê draft/contacto de Org B | Teste de integração |
| A9 | PII | Nenhum email/telefone no texto embedado/logs | Teste automático + scan |
| A10 | Latência | p95 ≤ 600 ms (API) / ≤ 300 ms (local) | 100 queries sintéticas |
| A11 | Rollback | Flag off → resultados lexicais em < 1 min | Teste manual |
| A12 | Custo | Tokens do PoC < $5 | Relatório do script |
| A13 | Stale | Update de título re-embeda em < 5 min | Teste de job |
| A14 | Deletion | Apagar listagem remove embedding | Teste de cascata |
| A15 | Modelo local | e5-small carrega em < 2 GB RAM e p95 ≤ 600 ms | Medição no worker/CPU |

**Critério de decisão:** avançar para a Fase 1 apenas se A1–A9 passarem, A10/A15 estiverem dentro do alvo e o híbrido tiver +10% nDCG@10 sobre o lexical, sem regressão > 5% em códigos/números/negação. Caso contrário, manter a Fase 0 e documentar a decisão.

---

## 7. Métricas e análise

| Métrica | Alvo | Nota |
|---|---|---|
| nDCG@10 (híbrido) | ≥ 0,65 ou +10% vs lexical | Primária |
| Recall@10 | ≥ 0,80 | Só consultas com relevantes |
| MRR | ≥ 0,70 | Primeiro relevante |
| Zero-result | ≤ 2% | Excluir N/A |
| p95 latência | ≤ 600 ms API / ≤ 300 ms local | 100 queries |
| Custo do PoC | < $5 | Tokens + infra |
| Cobertura de embeddings | 100% das 1k | Sem buracos |
| PII | 0 | Teste |
| Isolamento | 100% | Teste |

**Análise por classe:** reportar nDCG@10 para sinónimos, gralhas, códigos, números, negação, intenção, cross-lingual, filtros. Uma média global pode esconder uma regressão grave.

**Significância:** bootstrap emparelhado sobre as 60 consultas; reportar IC 95%. Com 60 consultas, diferenças < 5% não são conclusivas.

---

## 8. Riscos do PoC

| Risco | Mitigação |
|---|---|
| Dados insuficientes/ enviesados | Estratificar; usar seed + sintético; documentar limitações. |
| Julgamento subjetivo | Requisitos obrigatórios antes de ver resultados; duplo julgamento em 20%; adjudicação. |
| Overfitting ao golden set | Guardar 10 consultas de *holdout*; não ajustar depois de ver. |
| APIs externas/ PII | Usar dados anonimizados; DPA; orçamento máximo; preferir BGE-M3 se não houver aprovação. |
| Rate limits/ latência | Batch, backoff, cache; medir p95. |
| Extensão indisponível | Confirmar pgvector no Postgres alvo; usar imagem Docker no PoC. |
| Modelo muda | Pin de revisão; guardar `modelRevision`; re-embedar se necessário. |
| Custo inesperado | `--max-usd`; alertas; batch. |
| Conclusão prematura | Critérios escritos antes; relatório com IC; decisão go/no-go. |

---

## 9. Entregáveis

1. `docs/eval/golden-set.v1.json` — 60 consultas + julgamentos.
2. `docs/17b-poc-results.md` — resultados, tabelas, latência, custo, análise por classe, decisão.
3. Branch local (sem PR) com:
   - migração aditiva;
   - módulo `search`/`embeddings` (PoC);
   - scripts `backfill-embeddings.ts`, `eval-search.ts`;
   - testes de PII/isolamento.
4. Memo de decisão para o ADR 0001: `accepted`, `rejected` ou `accepted com condições`.

**Não** abrir PR nem fazer deploy de produção no âmbito do PoC.

---

## 10. Cronograma sugerido (2–3 semanas, 15 dev-days)

| Semana | Dias | Atividade |
|---|---|---|
| 1 | 1–2 | T0 setup + T1 golden set |
| 1 | 3–5 | T2 lexical + T3 schema + T4 adapter |
| 2 | 6–8 | T5 backfill + T6 híbrido |
| 2 | 9–10 | T7 avaliação + início de T8 |
| 3 | 11–15 | T8 latência + T9 segurança + T10 relatório/decisão + buffer |

Na variante PC fraco, o cronograma encolhe para ~2 semanas: 500 listagens, 40 consultas e `multilingual-e5-small`. Se o julgamento do golden set atrasar, o PoC atrasa; não comprimir a avaliação. Um PoC sem julgamento é uma demo, não uma decisão.

---

## 11. Referências

As referências estão no documento principal, §17. Para este plano, são centrais:

- pgvector README/CHANGELOG (imagem `pgvector/pgvector:pg18`, HNSW/IVFFlat, iterative scans) — refs. 1–2.
- PostgreSQL 18 FTS/`unaccent`/`pg_trgm` — refs. 3–7.
- Prisma 7 `Unsupported`/raw queries — refs. 9–10.
- Cohere Embed 5, OpenAI 3-large, BGE-M3, e5-small — refs. 14–19, 24–25, 60.
- RRF, MTEB/MIRACL — refs. 29–32.
- Vec2Text (PII) — ref. 33.
