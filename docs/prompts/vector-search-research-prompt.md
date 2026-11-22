# Prompt de research — Vector Search na CapCapacity

> **Como usar:** cola tudo o que está abaixo numa AI com pesquisa web (Deep Research, ChatGPT, Claude, Gemini, etc.). Se a AI tiver acesso ao repositório, melhor — o prompt já indica os ficheiros a ler. O objetivo é produzir research e documentação de decisão, não código de produção.

---

## Papel

És um(a) engenheiro(a) sénior de search/IR (information retrieval) e technical writer, com experiência em marketplaces B2B, pesquisa híbrida (lexical + vetorial), PostgreSQL/pgvector, embeddings multilingues e avaliação de relevância. O teu trabalho é **pesquisar, comparar e documentar uma decisão**, não implementar código de produção.

## Contexto

**Produto.** A CapCapacity é um marketplace B2B que liga empresas com capacidade ociosa (produção, armazenamento, equipamento, turnos) a empresas que precisam dessa capacidade. As empresas publicam **Ofertas** (capacidade disponível) e **Necessidades** (procura), ambas com categoria, título, descrição e atributos variáveis em JSONB. Já existe um motor de matching determinístico (compatibilidade, cobertura, confiança, explicação) que não deve ser substituído por pesquisa semântica.

**Stack.** Next.js 16.4.6 (App Router, RSC), React 19, TypeScript, tRPC 11, Zod, Prisma 7.10.1 com `@prisma/adapter-pg`, PostgreSQL 18 (Docker `postgres:18-alpine`), Better Auth (organizações/tenancy), next-intl (pt-PT default, en), Tailwind/shadcn, Vitest/Playwright, pnpm. Sem Redis, sem fila, sem serviço de jobs, sem pgvector instalado.

**Estado atual da pesquisa.**
- `src/features/listings/components/public-listings.tsx` faz `haystack.includes(query)` no cliente, sobre os itens já carregados.
- Os routers `offer.listPublic` e `need.listPublic` devolvem no máximo 48 itens (cursor), ordenados por `createdAt`.
- A pesquisa passa por `toLowerCase`, mas não ignora acentos, não tolera gralhas, não ranqueia e não vê itens fora da página carregada.
- `docs/01-visao-geral.md` diz explicitamente que pesquisa semântica, pgvector e PostGIS estão fora do MVP; `docs/05-funcionalidades.md` tem F-DISC-04 (pesquisa semântica, Futuro) e F-AI-06; `docs/12-decisoes-abertas.md` tem D16 (jobs), D18 (pgvector) e D19 (serviço Python de IA). O alojamento de produção ainda não está decidido (D13/D33; provável contentor Node + PostgreSQL gerido, possivelmente Supabase).

**Modelo de dados relevante.** `Offer` e `Need` (`organizationId`, `categoryId`, `title`, `description`, `attributes` JSONB, `status`), `Category`, `AttributeDefinition` (`key`, `dataType`, `unit`, `isFilterable`), `CompanyProfile` (`location`), `Match` (scores + explicação). O isolamento por organização é requisito de segurança.

**Escala assumida (ajusta se tiveres dados melhores).** 5.000 ofertas + 5.000 necessidades no lançamento; crescimento para 100.000 listings em 24 meses; 50.000 pesquisas/mês no início; catálogo em pt-PT, com alguns utilizadores em inglês; descrições curtas (80–150 tokens em média).

**Leitura obrigatória (se tiveres acesso ao repositório).** `docs/01-visao-geral.md`, `docs/02-stack.md`, `docs/03-arquitetura.md`, `docs/06-modelo-de-dados.md`, `docs/07-api.md`, `docs/08-matching.md`, `docs/10-seguranca.md`, `docs/12-decisoes-abertas.md`, `docs/16-plano-de-execucao.md`, `prisma/schema.prisma`, `src/server/modules/offers/service.ts`, `src/server/modules/needs/service.ts`, `src/features/listings/components/public-listings.tsx`. Cita ficheiros e linhas quando possível.

## Objetivo

Produzir um documento de research + decisão que responda, com evidência e números: **a CapCapacity deve adicionar pesquisa vetorial? Se sim, com que arquitetura, modelo de embeddings, pipeline de indexação, estratégia híbrida, custos, riscos e plano de rollout? Se não, porquê e o que fazer em vez disso?**

Avalia estes casos de uso **separadamente**, porque têm valor e custos diferentes:

- **A. Pesquisa pública por texto** — listagens e filtros (substituir/complementar o `includes` atual).
- **B. Recall semântico no matching** — encontrar ofertas candidatas para uma necessidade por significado, antes do scoring determinístico.
- **C. Assistência ao preenchimento/extração** — apenas nota se for relevante; está fora do âmbito principal.

## Perguntas de research (todas obrigatórias)

1. **Estado da arte em e-commerce/marketplaces.** Como funcionam pesquisas tipo Worten/Amazon/Zalando (normalização, FTS, sinónimos, tolerância a gralhas, query understanding, learning-to-rank, híbrido lexical+vetorial)? O que é relevante para um marketplace B2B pequeno e o que é overkill? Usa engineering blogs, docs de Algolia/Elastic/Meilisearch e papers.
2. **Qualidade de retrieval.** Onde é que a pesquisa lexical (tsvector pt-PT, `unaccent`, `pg_trgm`) falha neste catálogo? Dá exemplos concretos de queries e explica o que lexical, vetorial e híbrido devolvem. Inclui: sinónimos ("frigorífico" vs "câmara frigorífica" vs "armazém frigorificado"), gralhas, códigos de marca/modelo ("Bosch KGN56"), números/unidades ("200 paletes", "−18 °C"), negação ("sem no frost") e intenção ("preciso de capacidade para embalar 10k unidades/mês"). Diz claramente quando é que os embeddings **não** ajudam.
3. **Modelos de embeddings.** Compara pelo menos 5 opções adequadas a pt-PT/pt-BR (ex.: OpenAI text-embedding-3-small/large, Cohere Embed v4, Gemini embedding, Voyage, BGE-M3, multilingual-e5, jina-v3 — verifica os modelos atuais em nov/2026). Tabela com: dimensões, max tokens, suporte multilingue (evidência MTEB/MIRACL ou similar), custo por 1M tokens, latência, opção API vs local, licença, data residency, maturidade. Recomenda uma default e uma alternativa local.
4. **Armazenamento e índice.** Compara pgvector (Postgres 18) com Qdrant, Weaviate, Milvus, Pinecone e, se relevante, Meilisearch/Typesense/Elasticsearch/OpenSearch/Algolia e ParadeDB. Considera: 10k–1M vetores, QPS, filtros por tenant/status/categoria, hybrid search, custo operacional, lock-in, backups, complexidade. Inclui HNSW vs IVFFlat, `halfvec`/quantização, memória (fórmula com dimensões × N) e *iterative scans* do pgvector ≥0.8 para filtros. Matriz de decisão + default para a CapCapacity.
5. **Arquitetura no codebase.** Propõe: tabela de embeddings (schema SQL), relação com `Offer`/`Need`, campos de versão (`model`, `dimensions`, `content_hash`, `updated_at`), geração síncrona vs assíncrona, tabela de jobs/outbox (D16), backfill, re-embedding só quando o conteúdo muda, idempotência, retries, dead-letter, observabilidade. Tem em conta as limitações do Prisma 7 com o tipo `vector` (Client não lê/escreve; migração SQL manual/raw queries) e a ausência de Redis.
6. **Pesquisa híbrida.** Escreve o fluxo completo com SQL/TS ilustrativo: FTS pt-PT + trigram + vetor, fusão RRF (ou ponderada, justifica), filtros de status/categoria/localização, paginação, dedupe, boosts de negócio (ativo, verificado, recente, proximidade), explicabilidade. Mostra como manter o isolamento por organização e nunca indexar contactos/PII. Inclui orçamento de latência (p50/p95) e notas de query plan.
7. **Avaliação.** Propõe um golden set de ≥40 queries (pt/en, curtas/longas, gralhas, sinónimos, marca/modelo, números), com critérios de julgamento. Define métricas offline (recall@10, MRR, nDCG@10, zero-result rate) e online (CTR, contactos, conversão), logging e thresholds de aceitação para o PoC. Diz como evitar regressões e como fazer A/B.
8. **Custos e escala.** Calcula TCO para 1k/10k/100k/1M listings e 10k/100k/1M queries/mês: embeddings iniciais, re-embeddings, queries, armazenamento Postgres, RAM do índice, infra. Mostra fórmulas e pressupostos; distingue API vs self-hosted.
9. **Segurança, privacidade e compliance.** Enviar descrições de empresas para APIs externas de embeddings: que riscos (GDPR, data residency, contratos, retenção, PII)? Como minimizar? Inclui segredos, prompt injection (conteúdo é untrusted), isolamento por tenant e riscos de inversão de embeddings.
10. **Riscos e alternativas.** Quando **não** usar vector search; ganhos mais baratos primeiro (normalização de acentos, FTS no servidor, trigram, sinónimos, ranking); falhas típicas (cold start, índice stale, drift de modelo, colapso de recall com filtros, falsos positivos semânticos); rollback.
11. **Recomendação.** Plano faseado: Fase 0 (correções lexicais baratas), Fase 1 (pgvector híbrido), Fase 2 (motor dedicado só se os triggers forem atingidos). Inclui esforço em dev-days, pré-requisitos, critérios de saída e o que medir antes de avançar.

## Restrições

- **Não inventes** versões, preços, benchmarks ou APIs. Cada facto tem URL + data de acesso. Se não souberes, escreve "desconhecido" e diz como verificar.
- Distingue claramente **facto (com fonte)**, **estimativa (pressuposto explícito)** e **recomendação (opinião fundamentada)**.
- Usa fontes primárias: docs oficiais, model cards, README do pgvector, docs do Postgres/Prisma, páginas de preço, papers (HNSW, RRF, MTEB/MIRACL).
- Data de referência: **19 de novembro de 2026**. Verifica versões atuais e depreciações; não confies no teu cutoff.
- Código ilustrativo tem de ser compatível com Prisma 7.10.x, Next.js 16 App Router, TypeScript strict, PostgreSQL 18 e pgvector ≥0.8. SQL parametrizado; nada de injecção.
- Respeita as convenções do projeto (módulos em `src/server/modules`, routers tRPC, Zod, docs em pt-PT). Não proponhas microserviços, Kubernetes ou Redis por defeito; justifica qualquer infra nova.
- Mudanças de dados aditivas e migration-safe (sem downtime; backfill; dual-read/write se necessário).
- Não indexar contactos, emails, telefones ou dados privados de organizações.
- Mantém o matching determinístico como está; a pesquisa semântica é complemento de descoberta, não substituto.
- Escreve em **português europeu (pt-PT)**, com termos técnicos em inglês quando são standard. Tabelas > prosa; sem enchimento.

## Entregáveis

Se tiveres ferramentas de ficheiros, cria:

1. `docs/17-pesquisa-vector-search.md` — documento principal:
   - TL;DR + recomendação (≤400 palavras)
   - Contexto e limitações atuais (com referências a ficheiros/linhas)
   - Fundamentos mínimos (embeddings, cosseno, ANN, HNSW/IVF)
   - Opções + matriz de decisão
   - Arquitetura recomendada (diagrama Mermaid) + modelo de dados
   - Pipeline de ingestão/re-embedding
   - Fluxo de query e ranking híbrido (SQL ilustrativo)
   - Plano de avaliação + excerto do golden set
   - Modelo de custos + pressupostos
   - Segurança/privacidade
   - Riscos, mitigações e rollback
   - Rollout faseado com critérios de saída
   - Questões abertas
   - Referências numeradas (URL + data de acesso)
2. `docs/adr/0001-vector-search.md` — ADR: contexto, decisão, alternativas, consequências, estado "proposed".
3. `docs/17a-vector-search-poc.md` — plano de PoC: âmbito, tarefas, dataset, comandos, testes de aceitação, esforço estimado.
4. Atualiza o índice `docs/README.md` se o formato existente o permitir.

Se não tiveres acesso a ficheiros, devolve o markdown completo de cada documento, separado por `--- FILE: caminho ---`.

## Barra de qualidade (critérios de aceitação)

- [ ] Um founder não técnico percebe o TL;DR e a decisão.
- [ ] Todas as afirmações factuais têm fonte; nenhum número inventado.
- [ ] Há pelo menos 3 cenários concretos de queries da CapCapacity com trace lexical/vetorial/híbrido.
- [ ] A matriz de decisão cobre qualidade, custo, operação, lock-in e segurança.
- [ ] Os cálculos de custo e memória têm fórmulas e pressupostos.
- [ ] O documento diz explicitamente o que **não** fazer e quando parar.
- [ ] O plano faseado tem critérios de saída mensuráveis.
- [ ] Nenhuma recomendação viola as restrições da stack/segurança.
- [ ] As referências têm URL e data de acesso; versões verificadas em nov/2026.
- [ ] O ADR é consistente com o documento principal.

## Processo

1. Lê o contexto/ficheiros e lista pressupostos e restrições (≤10 bullets).
2. Faz a research com fontes; mantém uma tabela de notas (afirmação → fonte → data).
3. Desenha a matriz de decisão e a recomendação **antes** de escrever a prosa.
4. Escreve os entregáveis.
5. Faz uma passagem de consistência: números, versões, custos e nomes de modelos iguais em todos os documentos.
6. Termina com as perguntas que precisam de decisão humana (orçamento, residência de dados, QPS esperado, alojamento, apetite para APIs externas).

## Anti-objetivos

- Não implementes código de produção nem abras PRs.
- Não recomendes um vector DB só porque está na moda.
- Não proponhas substituir o PostgreSQL ou o monólito.
- Não uses benchmarks sem fonte.
- Não ignore o matching determinístico existente.
- Não escrevas "a IA entende o significado" sem explicar o que isso significa na prática.

## Perguntas de clarificação

Se alguma coisa for bloqueante, pergunta antes de assumir. Caso contrário, assume, declara o pressuposto e segue.
