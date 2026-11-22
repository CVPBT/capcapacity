# ADR 0001 — Pesquisa vetorial na CapCapacity

- **Estado:** `proposed`
- **Data:** 2026-11-19
- **Decisores:** fundador, lead de engenharia, responsável de produto
- **Documento principal:** [17 — Pesquisa e vector search](../17-pesquisa-vector-search.md)
- **PoC:** [17a — Plano de PoC](../17a-vector-search-poc.md)
- **Resultados do PoC:** [17b — Resultados](../17b-poc-results.md) (pipeline local executado; relevância N/A por falta de julgamentos; decisão inalterada)

---

## 1. Contexto

A CapCapacity é um marketplace B2B com ofertas e necessidades de capacidade. A pesquisa pública atual é feita no cliente, com `haystack.includes(query)` sobre os 48 itens carregados, sem normalização de acentos, tolerância a gralhas, sinónimos ou ranking (`src/features/listings/components/public-listings.tsx:203-218`). O servidor só filtra por `status` e, opcionalmente, `categoryId` (`src/server/modules/offers/service.ts:179-224`).

O motor de matching é determinístico, filtra por categoria exata e pontua compatibilidade, cobertura e confiança (`src/server/modules/matching/service.ts:191`, `:235`). Não deve ser substituído por similaridade vetorial.

A documentação classifica pesquisa semântica e pgvector como Futuro/Pós-MVP (`docs/01-visao-geral.md:71-72`; `docs/05-funcionalidades.md:148-150`, `:238`; D18 em `docs/12-decisoes-abertas.md:131-133`). A stack não tem Redis, fila ou serviço de jobs (D16).

A questão é: **adicionar pesquisa vetorial? Se sim, com que arquitetura, modelo e rollout? Se não, o que fazer em vez disso?**

---

## 2. Decisão

**Adotar uma abordagem faseada. Não adotar um vector database dedicado.**

1. **Fase 0 — pesquisa lexical no servidor (agora).**
   Implementar FTS pt-PT com `to_tsvector('portuguese', ...)`, `unaccent`, `pg_trgm` para gralhas, sinónimos por categoria e ranking com `ts_rank_cd`/boosts. Isto resolve cobertura, acentos, gralhas e ordenação sem novos serviços. Esforço estimado: 5–8 dev-days.

2. **Fase 1 — pgvector híbrido (MVP local; versão completa condicional).**
   No MVP em PC fraco, executar a variante local com `multilingual-e5-small` para validar o vector, mesmo que a Fase 0 seja razoável. Na versão completa, só avançar se a Fase 0 não atingir os critérios. Adicionar `pgvector` na mesma base de dados PostgreSQL 18, com:
   - tabelas `offer_embeddings`/`need_embeddings` (aditivas, com `model`, `modelRevision`, `dimensions`, `contentHash`);
   - pipeline assíncrono com outbox em Postgres (`embedding_jobs`, `FOR UPDATE SKIP LOCKED`), sem Redis;
   - pesquisa híbrida lexical + vector com RRF (`k=60`);
   - feature flags e rollback para lexical.
   Esforço estimado: 12–18 dev-days na versão completa; **8–12 dev-days na variante MVP local** (`multilingual-e5-small`, sem API).

3. **Modelo por omissão.**
   Para o PoC: **Cohere Embed 5 Pro com 1024 dimensões** (128k de contexto, 100+ idiomas, $0,12/M tokens, opção self-hosted). Alternativa local/air-gapped: **BGE-M3** (1024 dimensões, 8192 tokens, MIT). Alternativa com residência UE simples: **OpenAI `text-embedding-3-large` a 1024 dimensões** via endpoint EU. A escolha final é feita no PoC com o *golden set*. Se o DPA/região da Cohere não fechar, o default de produção passa a OpenAI 3-large @1024 (EU) ou BGE-M3 local. Para o **MVP em PC fraco**, o default é `multilingual-e5-small` @384 local (117M, MIT), sem API; BGE-M3 é o upgrade.

4. **Não adotar** Qdrant, Weaviate, Milvus, Pinecone, Elasticsearch/OpenSearch, Meilisearch, Typesense ou Algolia no lançamento. Não há escala, QPS ou requisito que o justifique; todas acrescentam um segundo sistema, sincronização e lock-in.

---

## 3. Alternativas consideradas

| Alternativa | Prós | Contras | Veredicto |
|---|---|---|---|
| **Só lexical (Fase 0)** | Barato, simples, auditável; resolve acentos/gralhas; sem dependências externas. | Pode falhar em intenção, sinónimos não previstos e cross-lingual. | **Adotada como primeiro passo.** |
| **pgvector + FTS (Fase 1)** | Uma base, ACID, backups, sem novo serviço; custo baixo; filtros SQL; lock-in baixo. | Prisma não lê/escreve `vector`; tuning de relevância; HNSW com filtros exige cuidado. | **Adotada condicionalmente.** |
| **Qdrant/Weaviate** | Melhor hybrid/filtros/quantização; escala horizontal. | Segundo sistema; deploy, backups, auth, sync; operação extra. | Adiar para Fase 2, só com triggers. |
| **Pinecone** | Zero ops; escala global. | Mínimo $50/mês; lock-in; segundo sistema. | Rejeitada no lançamento. |
| **Elasticsearch/OpenSearch** | BM25 maduro + kNN; agregações. | Pesado; não há cluster; overkill. | Rejeitada no lançamento. |
| **Meilisearch/Typesense** | Excelente lexical, typo/synonyms out-of-the-box, hybrid. | Duplicação de dados; vector menos maduro; sincronização. | Plano B se a pesquisa se tornar produto crítico. |
| **ParadeDB `pg_search`** | BM25 dentro do Postgres; hybrid. | Extensão adicional; disponibilidade gerida/versionamento a verificar. | Plano B para qualidade lexical. |
| **Algolia** | Time-to-market; relevância gerida. | Custo/lock-in; não alinha com “Postgres first”. | Rejeitada. |
| **LLM reranking** | Pode melhorar relevância. | Custo, latência, não-determinismo, prompt injection; sem dados. | Adiar; não no caminho crítico. |
| **Não fazer nada** | Zero custo. | A pesquisa atual é injuriável e perde listagens fora dos 48 itens. | Rejeitada. |

---

## 4. Consequências

### Positivas

- A Fase 0 resolve a maioria dos problemas reais com 5–8 dev-days e sem infraestrutura nova.
- A Fase 1 mantém uma só base de dados: backups, transações, isolamento e operação já conhecidos.
- O custo de embeddings é irrelevante nesta escala (< $0,25/mês a 10k/50k; < $6/mês a 1M/1M); na variante local, é $0 de API.
- O modelo é substituível: guardar texto fonte e metadados permite re-embedar; não há lock-in de vetores.
- O matching determinístico permanece intacto; a pesquisa é complemento de descoberta.
- A avaliação por *golden set* e A/B evita “fez-se porque era moda”.

### Negativas

- O Prisma 7 não lê/escreve o tipo `vector`; é preciso SQL parametrizado e migrações manuais.
- A relevância híbrida exige tuning (RRF, boosts, filtros) e um owner de avaliação.
- Há uma dependência de fornecedor de embeddings (ou de infraestrutura local, se for o caso).
- HNSW com filtros pode colapsar o recall; a 10k–100k, começar exato e medir.
- O pipeline assíncrono adiciona complexidade (jobs, retries, DLQ, reconciliação), ainda que sem Redis.

### Neutras

- É necessária a extensão `pgvector` no Postgres gerido; a Supabase documenta o suporte (ref. 12 do documento principal), mas a versão/região tem de ser confirmada.
- A pesquisa pública continua cross-tenant por desenho; o isolamento é garantido pela projeção de campos públicos e pelos filtros nas queries privadas.
- O custo de engenharia (12–18 dev-days) domina o TCO; o custo de tokens não é decisivo.

---

## 5. Critérios de saída

A Fase 1 só é declarada bem-sucedida se, no *golden set* de 60 consultas e no canary:

- nDCG@10 ≥ 0,65 **ou** +10% relativo sobre a Fase 0;
- recall@10 ≥ 0,80;
- zero-result ≤ 2%;
- p95 ≤ 600 ms com API externa / ≤ 300 ms com modelo local;
- nenhum email/telefone/PII no texto embedado;
- testes de isolamento por organização a passar;
- rollback por feature flag testado;
- nenhuma classe de consulta regride > 5%.

Se falhar, a decisão é **manter a Fase 0** e reavaliar apenas o caso B (recall no matching), num piloto separado. Não insistir na Fase 1 sem evidência.

---

## 6. Triggers para a Fase 2 (motor dedicado)

Só reconsiderar um vector database dedicado se, cumulativamente ou na maioria:

- > 1M vetores ativos ou > 5M no total;
- QPS sustentado > 50 (pico > 250);
- p95 > 800 ms após tuning (exato/HNSW/índices);
- necessidade de hybrid/facetas/multivector que o Postgres não serve bem;
- equipa de search dedicada e SLA > 99,9%;
- custo/ops do Postgres gerido desproporcional.

---

## 7. Seguimento

- [ ] Aprovar o orçamento da Fase 0 e da Fase 1 (incluindo DPA/região).
- [ ] Confirmar Supabase (ou outro Postgres gerido) e disponibilidade de `pgvector`.
- [ ] Nomear o owner do *golden set* e julgar 60 consultas.
- [ ] Executar o PoC (`docs/17a-vector-search-poc.md`) e comparar Cohere 5 Pro, OpenAI 3-large e BGE-M3.
- [ ] Implementar a Fase 0 e medir baseline.
- [ ] Decidir a Fase 1 com os critérios da §5.
- [ ] Reavaliar este ADR para `accepted` ou `rejected` após o PoC.

---

## 8. Referências

As referências completas estão no documento principal, §17. As principais decisões baseiam-se em:

- pgvector README/CHANGELOG (HNSW, IVFFlat, iterative scans, `halfvec`, armazenamento) — refs. 1–2.
- PostgreSQL 18 (FTS, `unaccent`, `pg_trgm`, volatilidade) — refs. 3–7, 57.
- Prisma 7 (`Unsupported`, raw queries) — refs. 9–10.
- Cohere Embed 5, OpenAI 3-large, BGE-M3, Voyage 4, Gemini 2, e5-small — refs. 14–28, 60.
- RRF, HNSW, MTEB, MIRACL, Vec2Text — refs. 29–33.
- Supabase, Pinecone, Qdrant, Weaviate, Zilliz, ParadeDB — refs. 12–13, 41–50.
