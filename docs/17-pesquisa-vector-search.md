# 17 — Pesquisa e vector search na CapCapacity

> Documento de research e decisão. **Data de referência:** 19 de novembro de 2026.
> **Âmbito:** pesquisa pública por texto (A), recall semântico no matching (B) e uma nota sobre extração/assistência (C).
> **Não é:** implementação de produção, proposta de substituição do matching determinístico ou defesa de um vector database por moda.

**Legenda de evidência**

| Marca | Significado |
|---|---|
| **F** | Facto verificado numa fonte identificada (primária ou secundária); a fonte está numerada (ex.: `(18, 19)`). Quando é vendor/secundária, o texto diz. |
| **E** | Estimativa com pressuposto explícito; não é um benchmark nem um preço de fornecedor. |
| **R** | Recomendação/opinião fundamentada da equipa; pode ser discutida. |

Todos os preços estão em USD, sem IVA. A conversão para EUR não é feita porque o câmbio varia; usar o câmbio do dia ao orçamentar.

---

## 1. TL;DR e recomendação

**Sim, a CapCapacity deve preparar pesquisa vetorial — mas só depois de corrigir a lexical e sem adicionar um vector database.** A pesquisa atual é um `haystack.includes(query)` no browser, sobre os 48 itens carregados, sem acentos, gralhas ou ranking por relevância (`public-listings.tsx:203-218`). O primeiro ganho vem de passar a pesquisa para o servidor e usar o PostgreSQL 18: FTS pt-PT, `unaccent`, `pg_trgm`, sinónimos e ranking. O vector search pode viver dentro do PostgreSQL; não é um serviço à parte. Em linguagem simples: primeiro arranjamos a pesquisa por palavras; só depois testamos a pesquisa por significado — e só se os números mostrarem que vale a pena.

**Fase 0 (agora, 5–8 dev-days).** Pesquisa lexical no servidor sobre todo o catálogo, com normalização, gralhas, sinónimos, boosting e paginação. Resolve a maioria dos casos e cria o *golden set*.

**Fase 1 (vector search).** No MVP, variante local com `multilingual-e5-small` (8–12 dev-days); a versão completa/API (12–18) só se for necessária. Adicionar `pgvector` na mesma base: tabela de embeddings, fila de trabalho em Postgres e fusão de resultados (RRF). Sem segundo sistema, Redis ou duplicação.

**Modelo.** MVP em PC fraco: **`multilingual-e5-small` @384** (117M, CPU, MIT, 94 idiomas) (60), com BGE-M3 como upgrade (24, 25). PoC completo: **Cohere Embed 5 Pro @1024** (18, 19). Residência UE simples: **OpenAI 3-large @1024** via endpoint EU (15, 17). Não escolher 3-small só pelo preço: a diferença são cêntimos.

**Custos.** 10k listagens/50k pesquisas: embeddings < $0,25/mês, Postgres $25–30/mês. 1M/1M: embeddings < $6/mês, infra $225–235/mês. O maior custo é engenharia (§11).

**Critérios de saída.** nDCG@10 ≥ 0,65 ou +10% vs Fase 0; recall@10 ≥ 0,80; zero-result ≤ 2%; p95 ≤ 600 ms (API) / ≤ 300 ms (local); sem PII; isolamento testado; rollback testado.

**Não fazer.** Vector sozinho; indexar contactos/PII; substituir o matching; Qdrant/Weaviate/Milvus/Pinecone no lançamento; LLM a ranquear sem dados; avançar sem *golden set*.

**Parar.** Se a Fase 0 atingir nDCG@10 ≥ 0,65 e zero-result < 2%, não avançar para a versão completa/API no caso A. No MVP, a variante local pode ser feita na mesma para validar o vector, mas com custo zero e prazo curto; se não bater o lexical, fica atrás da flag.

---

## 2. Contexto, pressupostos e limitações atuais

### 2.1 O que existe hoje

| Observação | Evidência no código/documentação |
|---|---|
| A pesquisa é feita no cliente, depois de os itens já estarem carregados. | `src/features/listings/components/public-listings.tsx:203-218`: `const query = search.trim().toLowerCase()` e `haystack.includes(query)`. |
| A página carrega no máximo 48 itens por tipo. | `public-listings.tsx:116-123` (`limit: 48`); o router limita a 50 (`src/server/api/routers/offer.ts:81-89`). |
| O servidor só filtra por `status` e, opcionalmente, `categoryId`; o resto é filtro de cliente. | `src/server/modules/offers/service.ts:179-224`; `src/server/modules/needs/service.ts:179-223`. |
| A ordenação por omissão é `createdAt desc`; não há ranking por relevância (há sorts de cliente por título/capacidade). | `src/server/modules/offers/service.ts:213`; `public-listings.tsx:270-320`. |
| Não há normalização de acentos, tolerância a gralhas, sinónimos ou stemming na pesquisa atual. | `toLowerCase()` + `includes()`; nenhuma chamada a FTS/`unaccent`/`pg_trgm`. |
| A pesquisa está autenticada (`protectedProcedure`), apesar de a documentação falar em descoberta pública. | `src/server/api/routers/offer.ts:81-89`; D30 em `docs/12-decisoes-abertas.md:191-196`. |
| O matching é determinístico e filtra por categoria exata antes de pontuar. | `src/server/modules/matching/service.ts:191` e `:235` (`if (need.categoryId !== offer.categoryId) continue`). |
| A documentação classifica pesquisa semântica/pgvector como Futuro/Pós-MVP. | `docs/01-visao-geral.md:71-72`; `docs/05-funcionalidades.md:148-150` e `:238`; D18 em `docs/12-decisoes-abertas.md:131-133`. |
| Não há Redis, fila ou serviço de jobs. | Stack e `docker-compose.yml`; D16 em `docs/12-decisoes-abertas.md:122-125`. |

**Consequência prática.** Uma pesquisa por “frigorifico” não encontra “frigorífico”; “camara” não encontra “câmara”; “armazém frigorificado” não encontra “câmara frigorífica”; e, se o resultado estiver na página 2, não existe para o utilizador. O problema é de **cobertura e normalização**, não de “IA”.

### 2.2 Pressupostos

1. **Escala:** 5 000 ofertas + 5 000 necessidades no lançamento (10 000 listagens), crescimento para 100 000 em 24 meses; 50 000 pesquisas/mês no início. Ajustar se os dados reais forem melhores.
2. **Texto:** descrições curtas, 80–150 tokens; assumimos **150 tokens/listagem** (título + descrição + categoria + atributos permitidos) e **15 tokens/consulta**.
3. **Atualização:** 20% do catálogo muda por mês e é re-embedado; o resto só muda quando o conteúdo muda.
4. **Idioma:** pt-PT é o default; inglês é uma minoria (assumimos 10% das consultas). O catálogo pode ter termos ingleses (“co-packing”, “cold storage”).
5. **Infra:** PostgreSQL 18, Prisma 7.10.x, Next.js 16.4.x; sem Redis, sem fila dedicada, sem pgvector instalado hoje. Produção provavelmente em contentor Node + PostgreSQL gerido, possivelmente Supabase (D13/D33).
6. **Dados externos:** enviar descrições para uma API de embeddings só é permitido com DPA, base legal e mecanismo de transferência adequado; caso contrário, usar modelo local.
7. **Isolamento:** pesquisa pública é cross-tenant por desenho, mas só pode expor listagens `ACTIVE` e campos públicos; pesquisa privada e matching filtram sempre por `organizationId`.
8. **PII:** contactos, emails, telefones, NIF/IBAN e notas internas não entram no texto a embedar nem nos logs.
9. **Avaliação:** haverá um *golden set* de 60 consultas julgadas por especialistas de domínio; sem isso, não há decisão defensável.
10. **Custo:** preços de fornecedor em USD; engenharia a €400/dia é uma estimativa interna, não um preço de mercado.

**Limitações deste research:** não executámos o PoC nem medimos o catálogo real; os preços são de novembro de 2026 e podem mudar; não tivemos acesso a logs de pesquisa de produção; os benchmarks públicos não cobrem especificamente pt-PT/B2B. A decisão final depende do *golden set* e do PoC, não deste documento.

### 2.3 Fora de âmbito

- Substituir o matching determinístico por similaridade vetorial.
- Extração automática de atributos por LLM (caso C); é um projeto separado, com riscos e custos próprios.
- Pesquisa geográfica com raio real; isso é PostGIS (D17), não pgvector.
- Personalização, learning-to-rank, multimodal (imagens/PDF) e pesquisa por voz.
- Migrar para microserviços, Kubernetes ou um vector database dedicado.

**Resumo dos três casos de uso:**

| Caso | Decisão | Quando |
|---|---|---|
| **A. Pesquisa pública** | Fase 0 lexical + Fase 1 local (`multilingual-e5-small`) no MVP; versão completa/API só se necessária. | MVP: já; completo: condicional. |
| **B. Recall no matching** | Não no MVP; piloto separado, reutilizando o pipeline, sem alterar o scorer. | Depois da Fase 1, com evidência de matches perdidos. |
| **C. Extração/assistência** | Fora de âmbito; é um projeto de LLM/regras, não de vector search. | Só com necessidade real e revisão humana. |

### 2.4 Fluxos end-to-end

Há quatro fluxos distintos. **Pesquisa e matching não são a mesma coisa**: a pesquisa encontra listagens; o matching compara pares oferta/necessidade.

| Fluxo | Hoje | Alvo do MVP local |
|---|---|---|
| **Publicação** | `createOffer`/`createNeed` valida atributos e grava `DRAFT`/`ACTIVE`; `listPublic` só mostra `ACTIVE`. | Igual. |
| **Pesquisa** | Cliente filtra até 48 itens com `includes`; sem acentos/gralhas/ranking. | `search.listings` no servidor: FTS + trigram + vector local + RRF; fallback lexical. |
| **Embeddings** | Não existe. | `multilingual-e5-small` local; backfill + jobs; `offer_embeddings`/`need_embeddings`. |
| **Matching** | Determinístico, sob pedido, por categoria + atributos; não usa vector. | Igual; o vector só entra num piloto separado do caso B. |
| **Contacto** | `match.unlockContact` valida quota/acesso e grava `Match` + `MatchAccess`. | Igual. |

```mermaid
flowchart LR
    P[Offer / Need ACTIVE] --> S[Pesquisa híbrida]
    P --> M[Matching determinístico]
    S --> R[Resultados de pesquisa]
    M --> U[Unlock de contacto]
    U --> A[(Match + MatchAccess)]
```

**Regra de fronteira:** a pesquisa pode usar embeddings; o matching **não** muda o scorer nem as regras de compatibilidade. O caso B (recall semântico) é um piloto à parte, atrás de flag.

### 2.5 Matching em uma página

O matching atual está em `src/server/modules/matching/service.ts` e `score.ts`; o desenho completo está em [08 — Matching](./08-matching.md). **O documento 08 descreve o alvo; o código atual ainda não implementa todos os filtros.**

| Etapa | O que acontece |
|---|---|
| **1. Candidatos** | `match.list` carrega ofertas/necessidades `ACTIVE` da organização e candidatos `ACTIVE` de **outras** organizações na **mesma categoria**. |
| **2. Filtros duros** | Só categoria/status/organização na seleção; capacidade, localização e certificações entram apenas se forem atributos pontuados. |
| **3. Pontuação** | `scorePair` percorre os `AttributeDefinition`: peso 1,5 se obrigatório, 1 se opcional; vazio = `unknown`; obrigatório falhado = par excluído. |
| **4. Cálculo** | `compatibility` = média ponderada dos fatores conhecidos; `coverage` = peso conhecido / peso total; `confidence` = `coverage`. |
| **5. Ordenação** | `compatibilityScore desc`, depois `confidenceScore desc`. |
| **6. Persistência** | `match.list` **não** grava; `Match` só é persistido no `unlockContact`, com `MatchAccess`. |
| **7. Acesso** | `contactUnlocked` vem de `match_access`; o contacto só é devolvido com acesso válido. |

**Limites atuais a não esquecer:**

- A seleção de candidatos é **só por categoria**; localização/raio e certificações ainda não são filtros de candidatos.
- Os pesos **1,5/1** estão no código; a documentação fala em pesos configuráveis, mas isso ainda não está implementado.
- `confidence = coverage`; não inclui verificação da empresa nem qualidade dos dados.
- `matches` não é persistido no `list`; para analytics/recall do caso B, é preciso registar.
- A pesquisa pública está autenticada (`protectedProcedure`); a abertura pública é a decisão D30.

**O que o vector não muda:** o scorer, os requisitos obrigatórios, a explicação e o desbloqueio de contacto. O vector pode, no máximo, **propor candidatos** que o scorer depois aceita ou rejeita.


---

## 3. Fundamentos mínimos

### 3.1 O que é um embedding

Um **embedding** é um vetor de números (por exemplo, 1024 números) que representa o conteúdo de um texto. Textos com significados próximos tendem a produzir vetores próximos no espaço; textos sem relação tendem a ficar longe. O modelo que produz o vetor é treinado em pares de textos e aprende associações estatísticas, não regras lógicas.

**O que “semântico” significa na prática:** o modelo aproxima “câmara frigorífica” de “armazém frigorificado” porque viu esses conceitos em contextos parecidos. Não compara números de forma fiável, tende a não distinguir “sem no frost” de “com no frost” e não sabe que “KGN56” é um código de modelo. Essa distinção é o centro deste documento.

### 3.2 Similaridade

Para vetores normalizados (norma 1), a similaridade de cosseno é o produto interno:

```text
cos(a, b) = (a · b) / (||a|| × ||b||)
```

O pgvector expõe a **distância de cosseno** (`<=>`), em que `similaridade = 1 - distância` (1). Também suporta produto interno (`<#>`, negativo) e L2 (`<->`). Para embeddings normalizados, produto interno e cosseno dão a mesma ordenação; o pgvector recomenda produto interno por ser mais rápido (1).

### 3.3 ANN, HNSW e IVFFlat

Uma pesquisa exata compara a consulta com todos os vetores: recall perfeito, custo linear. Uma pesquisa **aproximada (ANN)** troca um pouco de recall por latência.

| Índice | Ideia | Vantagens | Limites |
|---|---|---|---|
| **HNSW** | Grafo hierárquico de vizinhos; procura nos níveis superiores e desce. | Melhor relação velocidade/recall; não precisa de treino; aceita inserts. | Constrói mais devagar e usa mais memória; `m`, `ef_construction`, `ef_search` afetam recall/latência. |
| **IVFFlat** | Divide os vetores em `lists` clusters; procura só nas listas mais próximas. | Constrói mais rápido e usa menos memória. | Precisa de dados antes de criar o índice; `probes` afeta recall; pior relação velocidade/recall. |
| **Exato** | Seq scan sobre todos os vetores. | Recall perfeito; simples. | Custo cresce com N; a partir de ~100k pode doer. |

Fonte: README do pgvector (1); HNSW em Malkov & Yashunin (31).

**Para a CapCapacity:** com 10 000–100 000 vetores de 1024 dimensões, a pesquisa exata é surpreendentemente rápida (≈40–400 MB de dados) e dá recall perfeito. HNSW só é necessário quando a latência ou o volume o justificarem; começar exato e medir é mais seguro do que afinar HNSW às cegas.

---

## 4. Estado da arte em e-commerce/marketplaces

### 4.1 O pipeline típico

Os motores de pesquisa de marketplaces grandes não são “FTS ou vectores”: são uma cadeia.

```text
query
  → normalização (Unicode, minúsculas, acentos, pontuação)
  → tokenização + stemming + stopwords
  → correção de gralhas / prefixos
  → sinónimos e expansão
  → query understanding (categoria, marca, atributos, números, negação)
  → retrieval lexical (BM25/FTS) + retrieval vetorial + eventual sparse
  → fusão (RRF ou pesos) + filtros de negócio
  → ranking (regras, popularidade, LTR)
  → paginação, diversidade, explicação
```

**Amazon.** A Amazon descreve uma arquitetura multi-estágio: retrieval de candidatos, ranking e learning-to-rank; usa representações densas e esparsas, e reconhece que a estratégia lexical é melhor para *entity search* (“spearfishing”) enquanto a semântica é melhor para *topic search* (34). Isto é diretamente relevante: “Bosch KGN56” é entity search; “preciso de capacidade para embalar” é topic search.

**Zalando.** A Zalando descreve, em 2018, a passagem de um pipeline simbólico (Solr/Elasticsearch) para um modelo neural de retrieval cross-lingual, mas conclui que os dois se complementam (36). Em 2026, descreve a pesquisa como uma combinação de lexical e vector search, com NER para extrair atributos e um LLM-as-a-judge para avaliar relevância multilingue em escala (35). O detalhe importante não é o modelo: é a **combinação de sinais** e a **avaliação**.

**Worten.** A evidência pública sobre a Worten é de um chatbot interno de documentação com Azure AI Search + Azure OpenAI, não do motor de pesquisa do site de e-commerce (52). Não inferir a arquitetura do e-commerce a partir desse caso; seria inventar.

**Algolia.** Documenta explicitamente tolerância a gralhas, sinónimos, remoção de stopwords, facet tagging e fusão de keyword + vector (NeuralSearch) (37, 38). Um detalhe crítico: o retrieval semântico **não normaliza** maiúsculas/acentos; `canapé` e `canape` podem dar resultados diferentes, enquanto a parte lexical continua a normalizar (37). Isto prova que o vector não substitui a normalização lexical.

**Meilisearch.** Gera embeddings automaticamente, faz pesquisa keyword + semantic e funde com um `semanticRatio` configurável; avisa que mudar o modelo/embedder obriga a reindexar tudo e pode custar caro (39). A versão 1.37.0 é de março de 2026 (40).

**OpenSearch/AWS.** A AWS afirma que pesquisa híbrida costuma dar ~15% de melhoria em nDCG@10 sobre lexical ou vector sozinho, em test sets padrão; é uma afirmação de fornecedor, não um benchmark independente (51). Serve como ordem de grandeza, não como promessa.

### 4.2 O que é relevante para a CapCapacity

| Técnica | Relevância | Porquê |
|---|---|---|
| Normalização Unicode/acentos | **Alta** | “frigorifico” vs “frigorífico” é o caso mais comum em pt-PT. |
| FTS com stemming português | **Alta** | Cobre flexões (“armazém”/“armazéns”), mas não sinónimos. |
| `pg_trgm` para gralhas | **Alta** | “armazem frigorifico”, “camara”, “produçao”. |
| Sinónimos por categoria | **Alta** | “frigorífico” ↔ “câmara frigorífica” ↔ “armazém frigorificado”; “co-packing” ↔ “embalagem”. |
| Query understanding de números/unidades | **Alta** | “200 paletes”, “−18 °C”, “10k unidades/mês” não são semântica; são atributos. |
| Híbrido lexical + vector | **Média** | Ajuda em intenção e cross-lingual; não resolve números/negação. |
| Embeddings densos | **Média** | Bom para topic search e vocabulário não previsto; fraco em códigos e restrições. |
| Learning-to-rank | **Baixa agora** | Sem cliques/conversões suficientes, sofre overfitting e não é auditável. |
| Vector DB dedicado | **Baixa agora** | Escala e QPS não justificam; adiciona operação e lock-in. |
| Multimodal | **Fora** | O catálogo é textual; imagens não são o gargalo. |

### 4.3 O que é overkill

- **LTR neural** antes de haver 100k+ pesquisas com cliques e um *golden set* estável. Sem dados, aprende ruído.
- **Query understanding com LLM em cada pesquisa**: custo, latência, não-determinismo e risco de prompt injection; usar regras e dicionários primeiro.
- **Vector database dedicado** para 10k–100k vetores e ~0,02–0,4 QPS médios: é infraestrutura a mais para o problema.
- **Fine-tuning de embeddings** sem dados rotulados: não há sinal suficiente.
- **Personalização** antes de a pesquisa base ser relevante.

---

## 5. Qualidade de retrieval: onde o lexical falha

### 5.1 Baseline lexical no PostgreSQL 18

O PostgreSQL tem:
- `to_tsvector('portuguese', texto)` e `websearch_to_tsquery('portuguese', query)`; esta última aceita texto livre, frases entre aspas e `OR`, e nunca levanta erro de sintaxe (4).
- `unaccent`, um dicionário de texto que remove diacríticos (5).
- `pg_trgm`, com operadores de similaridade e índices GIN/GiST (6).
- `ts_rank_cd` para ranking lexical (4).

**Detalhe importante:** `unaccent()` é `STABLE`, não `IMMUTABLE` (57); não pode ser usado diretamente numa expressão de índice, porque o Postgres exige funções imutáveis em índices (7). A solução é um wrapper SQL `IMMUTABLE` ou uma coluna `tsvector` mantida por trigger. Isto é uma armadilha real de implementação, não um detalhe académico.

**Limites do lexical:**
- não conhece sinónimos;
- não entende intenção (“preciso de capacidade para embalar”);
- não compara números nem unidades;
- não lida bem com negação;
- códigos de marca/modelo podem ser tokenizados de forma estranha;
- descrições curtas dão pouco contexto estatístico.

### 5.2 Cenários concretos

> Os resultados abaixo são **ilustrativos** (títulos genéricos, não listagens reais). O objetivo é explicar o comportamento esperado; a validação é o PoC.

#### Cenário 1 — Sinónimos: “frigorífico” vs “câmara frigorífica” vs “armazém frigorificado”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | “frigorífico” encontra “frigorífico”, mas não “câmara frigorífica” (lexemas diferentes) nem “armazém frigorificado”; o trigram é baixo. Pode devolver 0–2 resultados. |
| **Vector** | Agrupa “câmara frigorífica”, “armazém frigorificado” e “congelação” no mesmo bairro semântico; encontra a intenção mesmo sem as palavras. Pode trazer “frigorífico doméstico” se existir no catálogo, porque também é frio. |
| **Híbrido** | FTS exato + expansão de sinónimos + recall vetorial + filtro de categoria “Armazenagem”. Melhor cobertura e precisão. |

**Veredicto:** o vector ajuda, mas um dicionário de sinónimos por categoria resolve os casos conhecidos com menos custo. Em rigor, não são sinónimos exatos: “armazém frigorificado” é um tipo de armazenagem; usar expansão ponderada, não substituição. O híbrido cobre o vocabulário não previsto.

#### Cenário 2 — Código de marca/modelo: “Bosch KGN56”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | O token “KGN56” é raro e altamente discriminativo; FTS/trigram encontram o modelo exato. É o melhor caso do lexical. |
| **Vector** | Pode aproximar de outros frigoríficos Bosch ou de eletrodomésticos; o código alfanumérico é mal representado e não há garantia de match exato. |
| **Híbrido** | O lexical deve dominar; o vector só entra como fallback se não houver match exato. Boost forte para match exato de título/SKU. |

**Veredicto:** embeddings **não ajudam**; podem até piorar. Aqui manda o lexical + trigram + atributo exato.

#### Cenário 3 — Números/unidades: “200 paletes”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | Tokeniza “200” e “paletes”; devolve qualquer armazém que fale de paletes, independentemente de ter 50 ou 2 000. `ts_rank` não compara quantidades. |
| **Vector** | Ignora a quantidade; devolve armazenagem em geral. Não sabe se 200 é muito ou pouco. |
| **Híbrido** | O query parser extrai `capacidade >= 200 paletes` e aplica um filtro no JSONB; o lexical/vector só ordenam os candidatos que já cumprem o número. |

**Veredicto:** embeddings **não ajudam** com números; o filtro estruturado decide.

#### Cenário 4 — Temperatura: “−18 °C”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | O sinal “−” e “°C” são pontuação/símbolos; “18” pode casar com “18 m²” ou “18 paletes”. Resultado ruidoso. |
| **Vector** | Pode reconhecer “congelação”/“frio”, mas não distingue −18 °C de −5 °C. |
| **Híbrido** | Parser extrai `temperatura <= -18`; filtro no atributo; boost para quem declara a faixa exata. |

**Veredicto:** atributo estruturado, não embedding.

#### Cenário 5 — Negação: “sem no frost”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | Encontra “no frost”, incluindo listagens “com no frost”; a negação é ignorada. |
| **Vector** | “sem no frost” e “com no frost” são próximos no espaço (ambos falam de no frost); a negação é um dos pontos fracos conhecidos de embeddings. |
| **Híbrido** | Detetar “sem” + termo e mapear para `noFrost = false` (ou `frostFree = true`); se o atributo não existir, mostrar “filtro indisponível” em vez de adivinhar. |

**Veredicto:** embeddings podem ser **piores** que o lexical; a negação tem de ser tratada como regra/atributo.

#### Cenário 6 — Intenção: “preciso de capacidade para embalar 10k unidades/mês”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | “capacidade” e “embalar” podem casar, mas “10k” e “unidades/mês” são tokens estranhos; perde “co-packing” e “linha de embalagem”. |
| **Vector** | Recorda “co-packing”, “embalagem primária”, “linha de embalagem”; é o caso em que o vector mais ajuda. Pode trazer “capacidade” genérica sem relação. |
| **Híbrido** | Parser identifica `processo=embalagem`, `volume>=10000/mês`; vector expande o vocabulário; filtros de categoria/atributo garantem precisão. |

**Veredicto:** o vector melhora o recall; os filtros e o parser fazem a precisão.

#### Cenário 7 — Gralhas/acentos: “armazem frigorifico”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | `unaccent` + trigram resolvem; FTS puro pode falhar por causa do acento. |
| **Vector** | Pode resolver, mas não é garantido; a Algolia documenta que o retrieval semântico não normaliza acentos (37). |
| **Híbrido** | Normalização lexical primeiro; vector como fallback. |

**Veredicto:** a correção mais barata é normalização + trigram, não embeddings.

#### Cenário 8 — Cross-lingual: “cold storage Portugal”

| Sistema | Resultado esperado |
|---|---|
| **Lexical** | Só encontra se o anúncio tiver “cold storage”; em pt-PT, normalmente não. |
| **Vector** | Um modelo multilingue aproxima “cold storage” de “armazenagem frigorífica”; é o caso ideal para vectores. |
| **Híbrido** | Vector para recall cross-lingual + filtros de localização/categoria; sinónimos EN→PT para os termos conhecidos. |

**Veredicto:** o vector ganha claramente; justifica-se se 10% das consultas forem em inglês ou se houver procura externa.

### 5.3 Quando os embeddings não ajudam

- **Códigos exatos** (marca/modelo/SKU): “KGN56”, “GA30”, referências internas.
- **Números e unidades**: capacidade, área, tonelagem, temperatura, prazo.
- **Negação e booleanos**: “sem no frost”, “sem certificação”, “não quero”.
- **Filtros de compliance**: ISO 9001, IFS, certificações obrigatórias.
- **Consultas de uma palavra rara** com match exato: o lexical é mais preciso.
- **Catálogo sem texto descritivo**: sem sinal, o embedding não inventa.
- **Stock em tempo real**: um embedding pode estar stale; o atributo transacional manda.
- **Quando não há avaliação**: sem *golden set*, não se sabe se o vector melhora ou piora.

---

## 6. Modelos de embeddings

### 6.1 Comparação

> **F** para dimensões/contexto/preço/licença; **E** para latência (não há benchmark comparável publicado para estes modelos em pt-PT). Os scores MTEB/MIRACL são **triagem**, não prova de qualidade no catálogo da CapCapacity.

| Modelo | Tipo/licença | Dimensões | Contexto | Evidência multilingue | Preço/1M tokens |
|---|---|---|---|---|---|
| **OpenAI `text-embedding-3-small`** | API, proprietário | 1536 (truncável) | 8192 | MTEB 62,3; MIRACL 44,0 (14, 58) | $0,02 (15) |
| **OpenAI `text-embedding-3-large`** | API, proprietário | 3072 (truncável para 1024) | 8192 | MTEB 64,6; MIRACL 54,9 (14, 58) | $0,13 (15) |
| **Cohere Embed 5 Pro** | API/self-host, proprietário | 2048 default; 256–2048; usar 1024 | 128k | 100+ idiomas; retrieval multimodal (18, 19) | $0,12 (19) |
| **Gemini Embedding 2** | API, proprietário | 128–3072; recomendado 768/1536/3072 | 8192 | 100+ idiomas; multimodal (20) | $0,20 (21) |
| **Voyage 4 Large** | API, proprietário | 1024 default; 256/512/2048 | 32k | Multilingue; retrieval geral (22) | $0,12 (23) |
| **BGE-M3** | Local, MIT | 1024 | 8192 | 100+ idiomas; dense+sparse+multi-vector (24, 25) | $0 (infra) |
| **multilingual-e5-small** | Local, MIT | **384** | 512 | 94 idiomas; 117M params; rápido em CPU (60) | $0 (infra) |
| **multilingual-e5-large** | Local, MIT | 1024 | 512 | 94 idiomas; MIRACL médio 66,6 (25, 26) | $0 (infra) |
| **Qwen3-Embedding-0.6B** | Local, Apache 2.0 | 1024 (32–1024) | 32k | 100+ idiomas; MTEB multilingue 64,33 (27) | $0 (infra) |
| **jina-embeddings-v3** | Local/API, **CC BY-NC 4.0** | 1024 (32–1024) | 8192 | 30 idiomas afinados, inclui pt (28) | $0 local; API à parte |

**Nota de atualização:** a Cohere lançou a família **Embed 5** em 2026-09-30; a v4 é a geração anterior. Este documento usa a v5 por ser a atual (19). O OpenAI ainda não tem uma geração 4/5 de embeddings na documentação oficial consultada; `text-embedding-3-small/large` continuam a ser os modelos listados (14, 15).

**Latência (E, a medir no PoC):** não há benchmarks comparáveis publicados para estes modelos em pt-PT; a latência depende do endpoint, região, batch e hardware. Ordem de grandeza:

| Opção | Latência de query (p50) | p95 | Observação |
|---|---:|---:|---|
| API (Cohere/OpenAI/Voyage/Gemini) | 50–150 ms | 200–400 ms | Rede + fila do fornecedor; medir na região escolhida. |
| Local CPU (e5-small/BGE-M3/Qwen3 0.6B) | 10–80 ms | 50–200 ms | Depende de threads/quantização; medir. |
| Local GPU | < 20 ms | 50–100 ms | Custo de GPU; overkill a 50k pesquisas/mês. |

**Nota de privacidade:** a Google indica que o tier pago do Gemini não é usado para melhorar os produtos (21); confirmar retenção e região no contrato. A OpenAI documenta EU residency para `/v1/embeddings` (17). Para Cohere e Voyage, a residência não ficou confirmada na documentação pública consultada; verificar no DPA/trust center antes de escolher.

**Leitura da tabela:**
- **OpenAI 3-large** é o mais maduro e simples, com residência UE documentada para `/v1/embeddings` (17). É a escolha de menor atrito contratual.
- **Cohere 5 Pro** tem o melhor pacote de contexto (128k), dimensões flexíveis, 100+ idiomas e opção self-hosted; é a escolha de maior qualidade potencial e flexibilidade (18, 19).
- **Voyage 4 Large** lidera um benchmark de terceiros (não peer-reviewed) de 200 consultas em outubro de 2026 (0,8514 nDCG@10), à frente de Cohere 5 Pro (0,8495), Gemini 2 (0,8297), OpenAI 3-large (0,7044), 3-small (0,6568), BGE-M3 (0,6136) e e5-large (0,6285) (53). É evidência útil, mas **não é pt-PT** e tem limitações metodológicas; não decidir só por ela.
- **Gemini 2** é forte e multimodal, mas o multimodal não é necessário e o custo é o mais alto da lista.
- **BGE-M3** é a escolha local madura: MIT, 8192 tokens, 100+ idiomas, dense+sparse; o modelo tem mais de dois anos, mas continua amplamente suportado.
- **Qwen3-Embedding-0.6B** é o desafiante local mais recente: Apache 2.0, 32k, 1024 dimensões, MTEB multilingue 64,33 (27). Precisa de validação em pt-PT e de infraestrutura de serving.
- **e5-large** é barato e conhecido, mas o contexto de 512 tokens e a idade tornam-no um baseline, não a escolha principal.
- **jina-v3** tem boa qualidade e português, mas a licença **CC BY-NC 4.0** impede uso comercial sem licença paga (28). Não usar por omissão.

### 6.2 Evidência multilingue: o que sabemos e o que não sabemos

- **MTEB** é um benchmark amplo, mas a versão inglesa não representa pt-PT (29).
- **MIRACL** cobre 18 idiomas, mas **não inclui português**; a tabela do paper BGE-M3 lista ar, bn, en, es, fa, fi, fr, hi, id, ja, ko, ru, sw, te, th, zh, de, yo (25, 30). Usar espanhol/francês como proxy é frágil.
- **MMTEB** cobre 250+ idiomas, mas os scores agregados escondem a variante pt-PT vs pt-BR e o domínio B2B (59).
- **Conclusão:** nenhum benchmark público decide por nós. O *golden set* da CapCapacity é a única evidência que conta para a decisão.

### 6.3 Recomendação de modelo

| Papel | Modelo | Porquê |
|---|---|---|
| **Default do PoC (API)** | **Cohere Embed 5 Pro @1024** | Melhor equilíbrio qualidade/contexto/preço; 100+ idiomas; opção self-host; $0,12/M (18, 19). |
| **Alternativa de qualidade (API)** | **Voyage 4 Large @1024** | Melhor score no benchmark de terceiros de out/2026; $0,12/M; confirmar residência/DPA (22, 23, 53). |
| **Fallback com residência UE simples** | **OpenAI 3-large @1024** | Endpoint EU documentado para embeddings; maturidade; $0,13/M (15, 17). |
| **MVP local em PC fraco** | **multilingual-e5-small @384** | 117M params, 384 dims, 512 tokens, MIT, 94 idiomas; ONNX/CPU; qualidade inferior, mas suficiente para validar (60). |
| **Upgrade local/air-gapped** | **BGE-M3 @1024** | MIT, 8192 tokens, 100+ idiomas, dense+sparse, ecossistema maduro; mais pesado em CPU (24, 25). |
| **Desafiante local** | **Qwen3-Embedding-0.6B @1024** | Apache 2.0, 32k, MTEB multilingue superior ao BGE-M3; validar serving e pt-PT (27). |
| **Não são a escolha por omissão** | OpenAI 3-small, Gemini 2, jina-v3, e5-large | 3-small é o mais fraco dos modelos de API comparados; Gemini é caro e multimodal; jina tem licença NC; e5 é baseline antigo. |

**Condição de produção:** se o DPA/região da Cohere não fechar, o default de produção passa a ser OpenAI 3-large @1024 (EU) ou BGE-M3 local; a escolha faz-se antes do rollout, não depois. O PoC pode usar Cohere com dados anonimizados.

**Porque não 3-small?** A diferença de custo é irrelevante nesta escala: em 10 000 listagens, o embedding inicial custa $0,03 com 3-small e $0,195 com 3-large; em 1 milhão, $3 vs $19,50 (estimativa com 150 tokens/listagem). O risco de escolher o modelo mais fraco e ter de re-embedar tudo é maior do que a poupança.

**Regra de ouro:** o modelo é uma dependência de fornecedor. Guardar `model`, `modelRevision`, `dimensions` e `contentHash` (que inclui a versão do template) em cada linha; nunca misturar vetores de modelos diferentes no mesmo índice.

### 6.4 MVP local em PC fraco (custo zero)

Se o requisito é **pesquisa vetorial no MVP**, sem gastar dinheiro e com hardware modesto, a escolha prática é:

| Item | Escolha |
|---|---|
| Modelo | **`multilingual-e5-small`** (384 dims, 512 tokens, 117M params, MIT) (60) |
| Runtime | ONNX/Transformers.js quantizado (`q8`) em Node, ou processo local de inferência; **sem GPU** |
| Índice | `pgvector` **exato** (sem HNSW) a 500–10 000 listagens |
| Pesquisa | Híbrida: FTS + trigram + vector, com fallback lexical |
| Custo de API | **$0** |
| Esforço MVP | **8–12 dev-days** (vs. 12–18 para a versão completa) |

**Porque este modelo:** 117M parâmetros e 384 dimensões são leves o suficiente para CPU; o ficheiro ONNX quantizado fica na ordem das centenas de MB; 94 idiomas incluem português; a licença MIT permite uso comercial. A qualidade é inferior ao BGE-M3/Cohere, mas o objetivo do MVP é provar o fluxo e medir o ganho, não maximizar nDCG.

**Ordem de grandeza (E, medir):** query em CPU ~10–50 ms; backfill de 1 000 listagens ~2–10 min; 10 000 listagens ~20–100 min. Se o CPU for muito fraco, correr o backfill offline e limitar o modelo a uma thread; não bloquear o event loop do Next.js.

**Quando subir para BGE-M3:** se o e5-small falhar o critério de +10% nDCG@10 ou se a taxa de resultados maus for visível. BGE-M3 é um modelo maior e mais lento em CPU; só vale a pena depois de o pipeline estar estável.

**Storage a 384 dims:** 10k listagens ~15 MB de payload (~34 MB com índice); 100k ~154 MB (~340 MB); 1M ~1,5 GB (~3,4 GB). Cabe num Postgres pequeno; a 1M, 8 GB de RAM é confortável.

**Prefixos e5:** usar `query: ` para a consulta e `passage: ` para o documento; sem isto, a qualidade cai. O `contentHash` inclui o template para forçar re-embedding se o prefixo mudar.

**Riscos específicos:** qualidade semântica inferior; limite de 512 tokens (ok para descrições de 80–150 tokens); CPU partilhado com o Next.js; modelo carregado por processo. Mitigação: singleton, cache LRU de queries, backfill offline e fallback lexical. Se o e5-small não bater o lexical, não forçar: mantém lexical e testa BGE-M3 ou uma API só quando houver evidência.

---

## 7. Armazenamento e índice

### 7.1 Opções

| Opção | Tipo | Hybrid/lexical | Filtros e tenant | Escala típica | Operação | Custo a 10k–1M | Lock-in | Nota |
|---|---|---|---|---|---|---|---|---|
| **pgvector + Postgres FTS** | Extensão Postgres | FTS + trigram + vector, fusão em SQL | SQL nativo; `organizationId`; partições se preciso | 10k–1M | **Baixa** (já há Postgres) | **Baixo** ($25–230/mês) | **Baixo** | Default; uma só base, backups e ACID. |
| **Qdrant** | Vector DB dedicado | RRF/DBSF, sparse+dense, filtros payload (41) | Payload index; multitenancy | 100k–10M+ | Média | Médio ($0–150+) | Médio | Boa API, self-host Rust. |
| **Weaviate** | Vector DB dedicado | BM25F + vector, fusão configurável (42) | Multi-tenancy, filtros | 100k–10M+ | Média | Médio ($45+) | Médio | Bom hybrid, compressão. |
| **Milvus/Zilliz** | Vector DB distribuído | Sparse+dense, partições (43) | 4 níveis de multi-tenancy | 1M–1B+ | Alta | Médio–alto ($126+) | Médio | Overkill para 10k. |
| **Pinecone** | Vector DB gerido | Hybrid/RRF, metadata filters (44) | Namespaces/metadata | 100k–1B+ | Baixa | $50+/mês mínimo (45) | **Alto** | Zero ops, mas segundo sistema. |
| **Meilisearch** | Search engine | Keyword + vector, `semanticRatio` | Filtros; multi-index | 100k–1M docs | Baixa–média | Baixo–médio | Médio | Excelente lexical; vector menos maduro. |
| **OpenSearch/Elasticsearch** | Search engine | BM25 + kNN, hybrid | Filtros, agregações | 1M+ | **Alta** | Médio–alto | Médio | Poderoso, pesado. |
| **ParadeDB `pg_search`** | Extensão Postgres | BM25 + vector (49) | SQL | 1M+ | Baixa–média | Baixo | Baixo | BM25 dentro do Postgres; disponibilidade gerida a verificar. |

**Matriz de decisão (pesos: qualidade 25%, hybrid 20%, operação 20%, custo 15%, lock-in 10%, segurança 10%).** Scores de 1–5 são uma avaliação qualitativa da equipa, não um benchmark.

| Opção | Qualidade | Hybrid | Operação | Custo | Lock-in | Segurança | **Score** |
|---|---:|---:|---:|---:|---:|---:|---:|
| **pgvector** | 4,0 | 3,5 | 5,0 | 5,0 | 5,0 | 5,0 | **4,45** |
| Qdrant | 5,0 | 5,0 | 3,5 | 3,5 | 4,0 | 4,5 | 4,33 |
| ParadeDB | 4,0 | 4,0 | 4,0 | 4,0 | 4,5 | 4,5 | 4,10 |
| Pinecone | 4,5 | 4,5 | 5,0 | 2,5 | 1,5 | 4,0 | 3,95 |
| Meilisearch | 3,5 | 4,0 | 4,5 | 4,0 | 4,0 | 3,5 | 3,93 |
| Weaviate | 4,5 | 4,5 | 3,0 | 3,0 | 3,5 | 4,5 | 3,88 |
| Milvus/Zilliz | 4,5 | 4,5 | 2,0 | 3,0 | 3,5 | 4,0 | 3,63 |
| OpenSearch/Elastic | 4,5 | 4,5 | 2,0 | 2,5 | 3,5 | 4,5 | 3,60 |

**Recomendação (R):** `pgvector` + FTS do Postgres. Não porque é o mais “avançado”, mas porque é o que ganha em operação, custo e lock-in, e a escala real não exige mais. Qdrant é o plano B se a pesquisa se tornar um produto crítico com QPS alto; ParadeDB é o plano B se o gargalo for a qualidade do BM25 dentro do Postgres.

### 7.2 HNSW vs IVFFlat

| Critério | HNSW | IVFFlat |
|---|---|---|
| Construção | Mais lenta; usa mais memória | Mais rápida; menos memória |
| Dados iniciais | Pode criar sem dados | Precisa de dados para treinar as listas |
| Query | Melhor velocidade/recall | Pior velocidade/recall |
| Parâmetros | `m` = 16, `ef_construction` = 64, `ef_search` = 40 | `lists` = rows/1000, `probes` = sqrt(lists) |
| Quando usar | Leitura intensa, 100k+ | Restrições de build/memória |
| Fonte | (1) | (1) |

**Limite de dimensões (F):** índices HNSW/IVFFlat em `vector` suportam até **2 000 dimensões**; `halfvec` suporta até 4 000 (1). Cohere 5 Pro (2048 default), Gemini 2 (3072) e OpenAI 3-large (3072) excedem o limite se usados nas dimensões nativas; usar 1024/1536 ou `halfvec`. Isto reforça a escolha de 1024 para o default.

**Default da CapCapacity (R):** começar com pesquisa **exata** até 100k; medir p95 e recall. Adicionar HNSW só se p95 > 300 ms ou se N > 100k. Criar o índice com `CREATE INDEX CONCURRENTLY` em produção (1). Medir o recall do HNSW contra a busca exata (`SET LOCAL enable_indexscan = off`) numa amostra de 100 queries. Não afinar `m`/`ef` antes de ter medições.

### 7.3 Memória e armazenamento

O pgvector documenta o armazenamento por vetor (1):

```text
vector(d)   = 4 × d + 8 bytes
halfvec(d)  = 2 × d + 8 bytes
bit(d)      = d / 8 + 8 bytes
```

**Fórmula de planeamento (E):**

```text
S_payload = N × (4 × d + 8) / 10^9 GB
S_total   ≈ 2,2 × S_payload       # tabela + índice HNSW + overhead
RAM       ≈ S_total × 1,2         # working set
```

O fator 2,2 é uma **estimativa** conservadora para tabela + índice HNSW + overhead; medir com `pg_relation_size()` e `pg_indexes_size()` no PoC. O README não publica uma fórmula de memória do índice HNSW; o valor real depende de `m`, fill factor, dead tuples e versão.

| N | 384 dims — e5-small (payload / total) | 1024 dims (payload / total 2,2×) | 1536 dims (payload / total) | halfvec 1024 (total) |
|---:|---:|---:|---:|---:|
| 1 000 | 0,002 / 0,003 GB | 0,004 / 0,01 GB | 0,006 / 0,01 GB | 0,002 GB |
| 10 000 | 0,015 / 0,034 GB | 0,041 / 0,09 GB | 0,062 / 0,14 GB | 0,05 GB |
| 100 000 | 0,15 / 0,34 GB | 0,41 / 0,90 GB | 0,62 / 1,35 GB | 0,45 GB |
| 1 000 000 | 1,54 / 3,40 GB | 4,10 / 9,03 GB | 6,15 / 13,53 GB | 4,52 GB |

**Leitura:** a 1M listagens com 1024 dimensões, o working set é ~9 GB; 16 GB de RAM é confortável. Com 1536 dimensões, ~13,5 GB; 32 GB é mais seguro. `halfvec` reduz para ~4,5 GB, mas só usar depois de medir a perda de recall. Para 1M+ com memória apertada, `binary_quantize(embedding)` no índice + re-rank com o vetor completo reduz o índice, mas exige re-rank e tuning (1).

### 7.4 Iterative scans e filtros

O pgvector aplica filtros **depois** de varrer o índice aproximado. Com HNSW e `ef_search=40`, se o filtro casar 10% das linhas, só ~4 resultados passam; é o “recall collapse” clássico (1). Desde a versão 0.8.0 há **iterative index scans** (2):

```sql
SET LOCAL hnsw.iterative_scan = relaxed_order;
SET LOCAL hnsw.max_scan_tuples = 20000;
SET LOCAL hnsw.ef_search = 100;
```

- `strict_order` mantém a ordem exata, mas pode ser mais lento.
- `relaxed_order` melhora o recall e pode devolver resultados ligeiramente fora de ordem; usar um CTE materializado para reordenar, se necessário (1).
- `ivfflat.iterative_scan` e `ivfflat.max_probes` são o equivalente para IVFFlat.

**Multitenancy:** o README avisa que partilhar um índice HNSW entre tenants faz com que vetores de um tenant afetem o recall e a velocidade dos outros; para isolamento, usar partições por lista ou tabelas separadas (1). Na CapCapacity, a pesquisa pública é cross-tenant por desenho; a pesquisa privada/matching deve filtrar por `organizationId`. A 10k–100k, a pesquisa exata com filtro é mais simples e previsível do que HNSW com filtro.

### 7.5 Índices de filtros do mercado (Sprint 6)

Os filtros do mercado deixaram de ser client-side e passaram a SQL sobre `offers`/`needs` (`src/server/modules/search/repository.ts`). A migração `20261122212725_ux_search_data` cria, por tabela:

- GIN em `attributes` com `jsonb_path_ops` (contenções `@>`);
- GIN nas expressões `attributes->'materials'` e `attributes->'certifications'` (contenção por chave);
- btree nas expressões `attributes->>'productionType'`, `storageType`, `equipmentType`, `availability` e `temperatureControlled`;
- btree na expressão `COALESCE` das chaves numéricas de capacidade/área (`monthlyCapacity`, `availableArea`, `capacity`, …), que serve `minCapacity` e o sort “Maior capacidade”;
- btree em `(status, publishedAt DESC, id)` para o feed de recentes;
- btree em `lower(company_profiles.location)` para o filtro de localização.

**Operação:** a migração usa `CREATE INDEX` para o fluxo normal do Prisma Migrate. Em produção com catálogo grande, criar os mesmos índices com `CREATE INDEX CONCURRENTLY` num passo separado (não pode correr dentro da transação da migração) ou numa janela de manutenção, e depois `ANALYZE offers; ANALYZE needs;`. As expressões dos índices têm de coincidir com as do repository; ao mudar uma chave de capacidade, atualizar ambos. O sort usa `NULLS LAST`, mas o índice Prisma é `DESC` (NULLS FIRST); as linhas `ACTIVE` devem ter sempre `publishedAt`, pelo que o planner pode usar o índice na mesma, mas validar com `EXPLAIN` se o volume crescer.

---

## 8. Arquitetura no codebase

### 8.1 Módulos

```text
src/server/modules/search/
  service.ts          # orquestra lexical + vector + RRF
  query.ts            # normalização, sinónimos, números, negação
  repository.ts       # SQL parametrizado (Prisma.$queryRaw)
  types.ts
src/server/modules/embeddings/
  provider.ts         # interface EmbeddingProvider
  providers/cohere.ts
  providers/openai.ts
  providers/local.ts  # e5-small/BGE-M3 via ONNX/TEI
  text.ts             # allowlist + redação de PII
  service.ts          # embed, hash, upsert
  worker.ts           # claim de jobs, retries, DLQ
src/server/api/routers/search.ts
src/app/api/cron/embeddings/route.ts
scripts/backfill-embeddings.ts
scripts/eval-search.ts
```

Regras:
- `src/server/**` continua server-only; a API key nunca chega ao cliente.
- O router `search` usa Zod e devolve DTOs, não linhas Prisma com o campo `embedding`.
- O módulo `search` não acede diretamente a tabelas de outros módulos; usa o serviço de ofertas/necessidades ou uma vista SQL de leitura.
- O matching determinístico não é alterado; o caso B é um piloto separado, atrás de flag.
- Não é necessário um serviço Python (D19) para o caso A: o adapter chama a API ou um servidor local TEI/INFINITY. Se o modelo local exigir GPU, isso é infraestrutura, não microserviço de negócio.

### 8.2 Modelo de dados

**Extensões e funções (migração SQL manual):**

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent é STABLE; o índice exige IMMUTABLE.
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
```

> O `docker-compose.yml` atual usa `postgres:18-alpine`, que **não** inclui pgvector; para o PoC/produção, usar `pgvector/pgvector:pg18` ou um Postgres gerido com a extensão. Em Postgres gerido (Supabase), `CREATE EXTENSION` pode ter de ser feito pelo dashboard/painel; verificar antes da migração (12). As extensões podem estar no schema `extensions`, não em `public`; nesse caso qualificar `extensions.unaccent` e ajustar o wrapper. Confirmar com `\dx` e `\df+ unaccent`. Confirmar a versão com `SELECT extversion FROM pg_extension WHERE extname = 'vector';`; os *iterative scans* exigem pgvector ≥ 0.8 (2). No shadow DB do Prisma Migrate, a extensão também tem de estar disponível; se não estiver, aplicar a migração com `prisma migrate deploy`/SQL manual. O wrapper `immutable_unaccent` é uma decisão consciente: se o dicionário mudar, é preciso `REINDEX`.

**Tabelas de embeddings (espelhar para `need_embeddings`):**

```sql
CREATE TABLE offer_embeddings (
  id             text PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  "offerId"      text NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  "organizationId" text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  model          text NOT NULL,
  "modelRevision" text NOT NULL,
  dimensions     integer NOT NULL,
  "contentHash"  text NOT NULL,
  embedding      vector NOT NULL,
  "createdAt"    timestamptz NOT NULL DEFAULT now(),
  "updatedAt"    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT offer_embeddings_dimensions_check
    CHECK (vector_dims(embedding) = dimensions),
  CONSTRAINT offer_embeddings_dimensions_range
    CHECK (dimensions BETWEEN 128 AND 3072),
  UNIQUE ("offerId", model)
);

CREATE INDEX offer_embeddings_org_model_idx
  ON offer_embeddings ("organizationId", model);

-- Índice parcial por modelo; expressão com dimensão fixa.
CREATE INDEX offer_embeddings_hnsw_1024
  ON offer_embeddings
  USING hnsw ((embedding::vector(1024)) vector_cosine_ops)
  WHERE model = 'embed-v5.0-pro';

CREATE INDEX offer_embeddings_hnsw_1536
  ON offer_embeddings
  USING hnsw ((embedding::vector(1536)) vector_cosine_ops)
  WHERE model = 'openai-text-embedding-3-small';
```

**MVP local:** para `multilingual-e5-small` @384 com 500–10 000 listagens, não criar HNSW; usar pesquisa exata (`ORDER BY embedding::vector(384) <=> ...`). Se precisares de índice, o padrão é `vector(384)`.

**Porque `vector` sem dimensão?** Permite guardar modelos de 1024 e 1536 na mesma tabela, com índices parciais e expressão; é o padrão documentado para dimensões diferentes (1). A desvantagem é que a query tem de fazer cast explícito e o Prisma não lê o campo. Se usares `text-embedding-3-large` truncado a 1024, cria um índice **1024** com `WHERE model = 'openai-text-embedding-3-large'`; o cast e o índice têm de coincidir com as dimensões efetivas.

**Prisma 7:** o tipo `vector` não tem equivalente no schema; usar `Unsupported("vector")` e nunca selecionar o campo no Client. O Prisma documenta que campos `Unsupported` são criados na migração mas **não ficam disponíveis no Client gerado** (9).

```prisma
model OfferEmbedding {
  id             String   @id @default(dbgenerated("gen_random_uuid()::text"))
  offerId        String
  offer          Offer    @relation(fields: [offerId], references: [id], onDelete: Cascade)
  organizationId String
  model          String
  modelRevision  String
  dimensions     Int
  contentHash    String
  embedding      Unsupported("vector")
  createdAt      DateTime @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime @updatedAt @db.Timestamptz(3)

  @@unique([offerId, model])
  @@index([organizationId, model])
  @@map("offer_embeddings")
}
```

> A migração é **aditiva**: criar tabelas/índices, backfill, dual-read opcional. Não alterar `offers`/`needs` para adicionar a coluna vetorial; manter as tabelas separadas reduz o risco e permite apagar/re-embedar sem tocar no domínio. Adicionar as relações inversas `embeddings OfferEmbedding[]` em `Offer` e `embeddings NeedEmbedding[]` em `Need`; sem isso, o Prisma não conhece a relação.
>
> O `id` usa `dbgenerated("gen_random_uuid()::text")` para coincidir com o `DEFAULT` da migração SQL. `@updatedAt` é gerido pelo Prisma Client; nos upserts em SQL raw, atualizar `"updatedAt" = now()` explicitamente.
>
> O rollback por **nome de modelo** mantém as linhas antigas (são outro `model`). Se o rollback for para uma **revisão anterior do mesmo modelo**, a linha é substituída pelo upsert em `("offerId", model)`; nesse caso é preciso re-embedar. Esta distinção tem de estar no runbook.

**Índices lexicais (sem coluna nova):**

```sql
CREATE INDEX CONCURRENTLY offers_fts_pt_idx
  ON offers
  USING gin (
    (setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(title,''))), 'A') ||
     setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(description,''))), 'B'))
  );

CREATE INDEX CONCURRENTLY offers_title_trgm_idx
  ON offers
  USING gin (immutable_unaccent(title) gin_trgm_ops);

CREATE INDEX CONCURRENTLY offers_category_status_idx
  ON offers ("categoryId", status, "createdAt" DESC);

-- Sprint 6: feed por data de publicação e filtros JSONB.
CREATE INDEX CONCURRENTLY offers_status_published_idx
  ON offers (status, "publishedAt" DESC, id);

CREATE INDEX CONCURRENTLY offers_attributes_gin_idx
  ON offers USING GIN (attributes jsonb_path_ops);

CREATE INDEX CONCURRENTLY offers_production_type_idx
  ON offers ((attributes->>'productionType'));
```

`setweight` permite dar mais peso ao título (A) do que à descrição (B); o `ts_rank_cd` usa esses pesos (4). A expressão tem de ser idêntica na query e no índice. **Nota operacional:** `CREATE INDEX CONCURRENTLY` não pode correr dentro de uma transação; executar num passo separado do runner de migrações ou usar `CREATE INDEX` numa janela de manutenção. A 10k–100k, a construção é rápida; a 1M, planear. A lista completa de índices de filtros (materiais, certificações, capacidade, temperatura, localização) está em §7.5.

**Jobs/outbox (D16, sem Redis):**

```sql
CREATE TYPE embedding_job_status AS ENUM ('PENDING','RUNNING','DONE','FAILED','CANCELLED');

CREATE TABLE embedding_jobs (
  id             bigserial PRIMARY KEY,
  "listingKind"  text NOT NULL CHECK ("listingKind" IN ('offer','need')),
  "listingId"    text NOT NULL,
  model          text NOT NULL,
  "contentHash"  text NOT NULL,
  status         embedding_job_status NOT NULL DEFAULT 'PENDING',
  attempts       integer NOT NULL DEFAULT 0,
  "nextRunAt"    timestamptz NOT NULL DEFAULT now(),
  "lastError"    text,
  "createdAt"    timestamptz NOT NULL DEFAULT now(),
  "updatedAt"    timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("listingKind", "listingId", model, "contentHash")
);

CREATE INDEX embedding_jobs_ready_idx
  ON embedding_jobs (status, "nextRunAt");
```

Claim atómico, sem Redis:

```sql
WITH claimed AS (
  SELECT id
  FROM embedding_jobs
  WHERE status = 'PENDING' AND "nextRunAt" <= now()
  ORDER BY "nextRunAt"
  LIMIT 20
  FOR UPDATE SKIP LOCKED
)
UPDATE embedding_jobs j
SET status = 'RUNNING', attempts = attempts + 1, "updatedAt" = now()
FROM claimed c
WHERE j.id = c.id
RETURNING j.*;
```

Os excertos SQL deste documento foram verificados numa instância PostgreSQL 18.7 + pgvector 0.8.7 com um schema mínimo; não substituem testes de integração. Não há FK polimórfica; a app valida `listingKind`/`listingId` e a limpeza é feita por cascata nas tabelas de embeddings ou por um job de reconciliação. O enqueue usa `INSERT ... ON CONFLICT ("listingKind", "listingId", model, "contentHash") DO UPDATE SET status = 'PENDING', "nextRunAt" = now()` para reativar um job `DONE`/`CANCELLED` com o mesmo hash (ex.: apagar e republicar). Jobs `RUNNING` com `"updatedAt"` há mais de 15 min são considerados órfãos e voltam a `PENDING` (lease).

### 8.3 Pipeline de ingestão/re-embedding

```mermaid
flowchart LR
    W[create/update Offer ou Need] --> H[buildEmbeddingText<br/>allowlist + redação PII]
    H --> C{contentHash mudou?}
    C -- não --> X[no-op]
    C -- sim --> J[(embedding_jobs<br/>PENDING)]
    J --> K[worker<br/>FOR UPDATE SKIP LOCKED]
    K --> P[provider de embeddings<br/>timeout + retry]
    P --> V[(offer_embeddings /<br/>need_embeddings)]
    V --> D[DONE]
    P -- erro --> R[backoff / FAILED]
    R --> J
```

1. **Escrita:** `createOffer`/`updateOffer` e equivalentes para needs calculam o `contentHash` do texto permitido e inserem um job **na mesma transação** da escrita. Se o hash não mudou, não há job.
2. **Worker:** claim com `FOR UPDATE SKIP LOCKED` (8), processa em lote, chama o provider com timeout, valida dimensão/finite, faz upsert e marca `DONE`. Antes do upsert, verifica se o `contentHash` atual da listagem ainda corresponde ao job; se não, marca `CANCELLED` e não escreve (job obsoleto). Em erro, incrementa `attempts` e agenda `nextRunAt` com backoff exponencial (30 s, 2 min, 10 min, 1 h, 6 h); após 5 tentativas, `FAILED`. Ao enfileirar um hash novo, jobs pendentes do mesmo `("listingKind", "listingId", model)` com hash antigo são marcados `CANCELLED`.
3. **Backfill:** script idempotente que percorre listagens `ACTIVE`, calcula hash e enfileira; processa em lotes; imprime progresso e custo estimado.
4. **Reconciliação:** cron noturno compara `offers`/`needs` ativos com embeddings e enfileira missing/mismatch; também deteta embeddings órfãos.
5. **Model migration:** dual-write do modelo novo e do antigo; backfill; avaliação offline; switch de `activeModel` por env/flag; manter o antigo para rollback; apagar depois de 30 dias.
6. **Apagar:** `ON DELETE CASCADE` remove embeddings; jobs pendentes do listing são marcados/ignorados; o worker valida a existência antes de chamar o provider.

**Síncrono vs assíncrono (R):** nunca embedar de forma síncrona no caminho de escrita. A escrita deve ser rápida e não falhar por causa do fornecedor; a pesquisa lexical funciona sem embedding. O `after()` do Next.js 16 pode ser usado para “acordar” o worker depois da resposta, mas **não** é a fonte de verdade (11); a fonte de verdade é a tabela de jobs. Em contentor persistente (D33), correr `worker.ts` num processo/loop separado; em serverless, um cron autenticado a cada minuto chama a rota de processamento.

**Idempotência:** o `contentHash` é SHA-256 do texto normalizado + modelo + revisão + versão do template. A chave única `("listingKind", "listingId", model, "contentHash")` evita trabalho duplicado; o upsert em `("offerId", model)` é idempotente.

**Retries/ DLQ:** `FAILED` é a dead-letter; um alerta e um relatório permitem reprocessar manualmente. Não apagar o erro; guardar `lastError` truncado (sem PII).

### 8.4 Observabilidade

| Métrica | Tipo | Alerta |
|---|---|---|
| `search_requests_total` | counter | queda > 50% vs dia anterior |
| `search_latency_ms` | histogram | p95 > 600 ms (API) / 300 ms (local) |
| `search_zero_results_total` | counter | > 5% durante 1 h |
| `embedding_jobs_pending` | gauge | > 1 000 ou > 15 min de lag |
| `embedding_job_failures_total` | counter | > 1% dos jobs |
| `embedding_tokens_total` | counter | > 120% do orçamento mensal |
| `embedding_lag_seconds` | gauge | > 1 h para listagens novas |
| `vector_index_size_bytes` | gauge | > 80% do disco/RAM |
| `db_index_hit_rate` | gauge | queda abrupta |

Logs: `requestId`, `queryHash`, `locale`, `filters`, `resultCount`, `latencyMs`, `experimentBucket`, `degraded` (vector indisponível). **Nunca** logar query crua se puder conter PII; para avaliação, usar uma tabela separada com consentimento e retenção curta.

---

## 9. Pesquisa híbrida

### 9.1 Fluxo completo

```mermaid
sequenceDiagram
    participant U as Utilizador
    participant N as Next.js/tRPC
    participant Q as Query understanding
    participant L as Lexical (FTS + trigram)
    participant E as Embedding provider
    participant V as pgvector
    participant F as RRF + boosts
    participant DB as Postgres

    U->>N: q, filtros, página
    N->>Q: normalizar, sinónimos, números/negação
    Q->>L: tsquery + trigram
    Q->>E: embed(query)
    E-->>Q: vetor
    Q->>V: ANN/exact + filtros
    L->>DB: top 100 lexical
    V->>DB: top 100 vector
    DB->>F: candidatos + ranks
    F->>F: RRF, dedupe, boosts, diversidade
    F-->>N: itens + razões + degraded?
    N-->>U: resultados
```

**Query understanding (R):**
- Normalizar Unicode; minúsculas; `unaccent` só para o lado lexical (guardar o original para display).
- Detetar frases entre aspas, códigos (regex alfanumérico), números/unidades, intervalos de temperatura e negação (“sem”, “não”, “exceto”).
- Mapear números/unidades para filtros JSONB usando `AttributeDefinition` (`key`, `dataType`, `unit`); se não houver atributo, não adivinhar — mostrar “filtro indisponível”.
- Sinónimos por categoria com pesos: equivalência two-way para termos realmente equivalentes; expansão one-way e peso menor para termos relacionados (“armazém frigorificado” → “câmara frigorífica”).
- Não corrigir automaticamente códigos/modelos; a correção de gralhas é para palavras, não para SKUs.
- Cache em processo (LRU) do embedding da query, com chave `normalizedQuery + model + dimensions`; sem Redis. Incluir no máximo ~1 000 entradas e invalidar quando o modelo ativo muda.

### 9.2 SQL ilustrativo

> Simplificado para legibilidade. Em produção, construir com `Prisma.sql` e fragmentos condicionais; **nunca** concatenar input do utilizador. O Prisma documenta que `$queryRaw` com template/`Prisma.sql` cria prepared statements seguros, e que as variantes `Unsafe` são vetores de SQL injection (10).

```sql
WITH params AS (
  SELECT
    $1::text        AS q,
    $2::vector      AS qvec,
    $3::text        AS category_id,
    $4::text        AS model
),
lex AS (
  SELECT
    o.id,
    ts_rank_cd(
      setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.title,''))), 'A') ||
      setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.description,''))), 'B'),
      websearch_to_tsquery('portuguese', immutable_unaccent((SELECT q FROM params)))
    ) AS score,
    row_number() OVER (
      ORDER BY ts_rank_cd(
        setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.title,''))), 'A') ||
        setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.description,''))), 'B'),
        websearch_to_tsquery('portuguese', immutable_unaccent((SELECT q FROM params)))
      ) DESC
    ) AS rank
  FROM offers o
  WHERE o.status = 'ACTIVE'
    AND ((SELECT category_id FROM params) IS NULL OR o."categoryId" = (SELECT category_id FROM params))
    AND (
      setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.title,''))), 'A') ||
      setweight(to_tsvector('portuguese', immutable_unaccent(coalesce(o.description,''))), 'B')
    ) @@ websearch_to_tsquery('portuguese', immutable_unaccent((SELECT q FROM params)))
  ORDER BY score DESC
  LIMIT 100
),
vec AS (
  SELECT
    o.id,
    1 - (e.embedding::vector(1024) <=> (SELECT qvec FROM params)) AS score,
    row_number() OVER (
      ORDER BY e.embedding::vector(1024) <=> (SELECT qvec FROM params)
    ) AS rank
  FROM offer_embeddings e
  JOIN offers o ON o.id = e."offerId"
  WHERE e.model = (SELECT model FROM params)
    AND o.status = 'ACTIVE'
    AND ((SELECT category_id FROM params) IS NULL OR o."categoryId" = (SELECT category_id FROM params))
  ORDER BY e.embedding::vector(1024) <=> (SELECT qvec FROM params)
  LIMIT 100
),
fused AS (
  SELECT id, SUM(1.0 / (60 + rank)) AS rrf
  FROM (
    SELECT id, rank FROM lex
    UNION ALL
    SELECT id, rank FROM vec
  ) u
  GROUP BY id
)
SELECT
  o.id, o.title, o.description, o."categoryId", o."createdAt",
  f.rrf,
  (SELECT rank FROM lex WHERE lex.id = o.id) AS lexical_rank,
  (SELECT rank FROM vec WHERE vec.id = o.id) AS vector_rank
FROM fused f
JOIN offers o ON o.id = f.id
ORDER BY f.rrf DESC, o."createdAt" DESC, o.id
LIMIT $5;
```

**Equivalente TypeScript (ilustrativo):**

```ts
import { Prisma } from "@/generated/prisma/client";

const vectorLiteral = `[${queryEmbedding.join(",")}]`;

const rows = await db.$queryRaw<SearchRow[]>(Prisma.sql`
  SELECT o.id, o.title, o.description, o."categoryId", o."createdAt"
  FROM offer_embeddings e
  JOIN offers o ON o.id = e."offerId"
  WHERE e.model = ${model}
    AND o.status = 'ACTIVE'
    AND (${categoryId}::text IS NULL OR o."categoryId" = ${categoryId}::text)
  ORDER BY e.embedding::vector(1024) <=> ${vectorLiteral}::vector
  LIMIT ${limit}
`);
```

O `@/generated/prisma/client` é o output do generator deste projeto; não usar `@prisma/client` diretamente. Fragmento ilustrativo: assume `db: PrismaClient`, `queryEmbedding: number[]` e parâmetros validados por Zod.

**Notas de implementação:**
- `qvec` deve ser passado como literal `'[0.1,0.2,...]'` e cast para `vector`; validar que todos os valores são finitos e que a dimensão é a esperada. Não interpolar números no SQL. Os placeholders `$1..$5` são ilustrativos; com `Prisma.sql`, usar `${...}` e deixar o Prisma criar os parâmetros.
- O cast `embedding::vector(1024)` e o índice parcial têm de corresponder ao **modelo ativo**; para 1536 ou 384 (e5-small), usar outro cast/índice. Misturar dimensões na mesma expressão dá erro ou lixo.
- A versão de produção compõe o SQL conforme há ou não vetor (pesquisa só lexical, só vector ou híbrida); o exemplo acima assume ambos.
- O filtro de categoria/status tem de estar **dentro** dos CTEs, não só no `SELECT` final; caso contrário, o HNSW devolve candidatos que depois são descartados e o recall colapsa.
- Para trigram, adicionar um CTE separado com `immutable_unaccent(title) % immutable_unaccent($1)` e um `LIMIT`; usar como fallback quando o lexical devolve < 5 resultados.
- Para pesquisa privada, acrescentar `AND o."organizationId" = $org` em **todos** os CTEs e no `SELECT` final. Para pesquisa pública, manter apenas `status='ACTIVE'` e uma projeção de campos públicos.
- O `ORDER BY` final deve incluir um tie-breaker determinístico (`id`) para paginação estável.
- **Filtros do mercado (Sprint 6):** os filtros JSONB/localização entram nos dois CTEs lexicais e na contagem. O caminho híbrido só corre quando não há filtros (e o sort é `relevance`); com filtros, usa-se o SQL lexical para não filtrar depois do retrieval vetorial. O scorer do matching e as tabelas de embeddings não são tocados.

### 9.3 Fusão, boosts, dedupe, paginação

**RRF (R):** `score(d) = Σ 1 / (k + rank_i(d))`, com `k=60` (valor usado no paper e comum em implementações) (32). Vantagens: não exige calibrar scores heterogéneos (BM25 vs cosseno), é robusto e explicável. A alternativa — soma ponderada de scores normalizados — é mais sensível à distribuição e só faz sentido depois de ter dados para aprender os pesos.

**Boosts de negócio (R):**
- `verified` +; `ACTIVE` +; `recente` + (decaimento suave, meia-vida ~90 dias, calculado sobre `publishedAt` e com fallback para `createdAt`).
- Match exato de título/SKU: para consultas que parecem códigos (regex), usar uma via lexical exata com prioridade; nos restantes, boost pequeno como desempate. Não deixar o boost dominar a relevância.
- Diversidade: máximo 2 itens por organização no top 10 da pesquisa pública, para não monopolizar.
- Localização: a 10k, filtro exato/trigram por `CompanyProfile.location`; raio real exige PostGIS (D17), não fingir com texto.
- **Não** usar a percentagem de cosseno como “match %” para o utilizador; não é calibrada. Mostrar razões: “corresponde ao termo”, “categoria compatível”, “anúncio verificado”, “semelhante ao que procura”.

**Dedupe:** por `id` de listagem; se a mesma listagem aparecer em lexical e vector, somar as contribuições RRF. Não deduplicar por organização antes do ranking; isso é um boost de diversidade, não um filtro.

**Paginação (R):** RRF não é estável para cursor keyset; usar `LIMIT/OFFSET` nas primeiras 5 páginas (máx. 200 resultados) e, a partir daí, pedir ao utilizador para refinar. Para listagens públicas, 48–100 resultados por página é suficiente; não vale a pena construir paginação profunda para um catálogo de 10k.

### 9.4 Orçamento de latência

**Alvos (E, a validar no PoC):**

| Etapa | p50 | p95 | Nota |
|---|---:|---:|---|
| Normalização/parse | 2 ms | 5 ms | Regras e dicionários em memória. |
| FTS + trigram | 5 ms | 20 ms | GIN; com 10k–100k. |
| Embedding da query (API) | 80 ms | 250 ms | Depende do fornecedor/região. |
| Embedding da query (local) | 20 ms | 80 ms | CPU/GPU; medir. |
| Vector search | 10 ms | 50 ms | Exato a 10k–100k; HNSW a 100k+. |
| Fusão + fetch | 5 ms | 15 ms | RRF em SQL. |
| Serialização/RSC | 10 ms | 30 ms | DTOs pequenos. |
| **Total API** | **~120 ms** | **~400–600 ms** | SLO p95 ≤ 600 ms. |
| **Total local** | **~60 ms** | **~250–300 ms** | SLO p95 ≤ 300 ms. |

**Notas de query plan:**
- `EXPLAIN (ANALYZE, BUFFERS)` em cada query; confirmar `Bitmap Index Scan` no GIN e `Index Scan` no HNSW.
- A 10k, o planner pode escolher `Seq Scan` para o vector; é aceitável e dá recall perfeito. Não forçar índice sem medir.
- Ver `rows removed by filter` e `Index Searches` (Postgres 18) para detetar filtro pós-índice.
- `ANALYZE offers; ANALYZE offer_embeddings;` após backfill.
- `pg_stat_statements` para queries lentas; `auto_explain` opcional em staging.
- `shared_buffers` ~25% da RAM; `maintenance_work_mem` alto para construir HNSW; `work_mem` para sorts (1).

---

## 10. Avaliação

### 10.1 Golden set (excerto)

O conjunto completo tem **60 consultas** no PoC (`docs/17a-vector-search-poc.md`). Excerto de 20, com critérios de julgamento:

| # | Consulta | Classe | Relevante (3) se… | Notas |
|---:|---|---|---|---|
| 1 | `armazém frigorífico` | Sinónimo | Categoria armazenagem + temperatura controlada | “frigorífico” vs “câmara frigorífica”. |
| 2 | `camara frigorifica -18` | Acento + número | Temperatura ≤ −18 °C | Testa acento e sinal. |
| 3 | `frigorifico industrial` | Sinónimo | Câmara/armazém frigorífico | Pode trazer doméstico; penalizar. |
| 4 | `armazem frigorificado` | Sinónimo | Armazenagem frigorífica | Variante de pt-PT. |
| 5 | `cold storage portugal` | Cross-lingual | Armazenagem frigorífica em PT | Testa multilingual. |
| 6 | `preciso de 500 m2 para armazenar paletes` | NL + número | Área ≥ 500 m² + paletes | Parser de área. |
| 7 | `quero subcontratar embalagem 10k unidades/mes` | NL + intenção | Processo=embalagem + volume ≥ 10k/mês | “co-packing”. |
| 8 | `produção CNC de peças em alumínio` | Categoria + material | CNC + alumínio | Caso base. |
| 9 | `maquinação de aço inox` | Sinónimo | CNC/maquinação + inox | “maquinação” vs “usinagem”. |
| 10 | `fresagem CNC 5 eixos` | Atributo | Fresagem + 5 eixos | Atributo técnico. |
| 11 | `torno CNC para séries pequenas` | NL | Torno + séries curtas | Intenção. |
| 12 | `Bosch KGN56` | Marca/modelo | Modelo exato | Vector deve perder para lexical. |
| 13 | `KGN56VI30` | Código | Código exato | Trigram/exact. |
| 14 | `Atlas Copco GA30` | Marca/modelo | Modelo exato | Código alfanumérico. |
| 15 | `empilhador eléctrico 2 toneladas` | Equipamento + número | Empilhador eléctrico + capacidade ≥ 2 t | Unidade. |
| 16 | `200 paletes` | Número | Capacidade ≥ 200 paletes | Filtro, não embedding. |
| 17 | `-18 °C` | Temperatura | Temperatura ≤ −18 °C | Sinal/units. |
| 18 | `sem no frost` | Negação | `noFrost=false`/`frostFree=true` | Excluir “com no frost”. |
| 19 | `com certificação ISO 9001` | Compliance | Certificação presente | Filtro booleano. |
| 20 | `armazem frigorifico` | Gralha/acento | Armazenagem frigorífica | `unaccent` + trigram. |

**Critérios de julgamento (0–3):**
- **3** = cumpre todos os requisitos obrigatórios (categoria, atributo crítico, capacidade/temperatura) e é uma boa resposta.
- **2** = relevante, mas falha um requisito não crítico (ex.: localização aproximada).
- **1** = adjacente; pode ser útil para explorar, mas não responde.
- **0** = irrelevante ou incompatível (ex.: “com no frost” para “sem no frost”).

Regras: o julgamento é cego ao sistema; cada consulta tem requisitos obrigatórios definidos antes de ver resultados; 20% das consultas são julgadas por duas pessoas e adjudicadas; guardar a versão do *golden set*.

### 10.2 Métricas offline

| Métrica | Fórmula/definição | Alvo PoC |
|---|---|---|
| **nDCG@10** | DCG@10 / IDCG@10; ganho `2^rel - 1`; desconto `log2(i+1)` | ≥ 0,65 ou +10% vs lexical |
| **Recall@10** | relevantes recuperados nos 10 primeiros / relevantes conhecidos | ≥ 0,80 |
| **MRR** | média de `1/rank` do primeiro relevante | ≥ 0,70 |
| **Zero-result rate** | consultas com 0 resultados / total | ≤ 2% |
| **Coverage@10** | consultas com ≥1 relevante no top 10 / total | ≥ 95% |
| **Precision@10** | relevantes no top 10 / 10 | monitorizar; não é o alvo principal |
| **Latency p95** | percentil 95 do tempo servidor | ≤ 600 ms API / ≤ 300 ms local |
| **Custo/consulta** | tokens × preço + infra | ≤ $0,001/consulta |

**Pooling:** para evitar viés, julgar a união dos top 20 de lexical, vector e híbrido, não só o top do sistema que se quer promover. Guardar os julgamentos e reutilizá-los; se uma consulta não tem relevantes conhecidos, excluir do recall (não contar como zero).

**Significância:** bootstrap de 1 000 reamostragens sobre as consultas; comparar sistemas com bootstrap emparelhado; reportar intervalo de confiança de 95%. Com 60 consultas, o intervalo é largo; não celebrar diferenças de 1–2 pontos.

### 10.3 Métricas online

| Métrica | O que mede | Uso |
|---|---|---|
| CTR@10 | cliques nos 10 primeiros / impressões | Sinal primário de relevância. |
| Contact unlock rate | desbloqueios após pesquisa / sessões de pesquisa | Métrica de negócio. |
| Conversion rate | contacto/negócio iniciado / sessão | Métrica de negócio (mais lenta). |
| Query reformulation rate | novas pesquisas na mesma sessão | Sinal de insatisfação. |
| Zero-result rate | sessões sem resultados | Guardrail. |
| Time to first click | tempo até ao primeiro clique | Experiência. |
| Search exit rate | saída após pesquisa | Guardrail. |
| p95 latency | tempo servidor | Guardrail técnico. |
| Custo/consulta | tokens + infra | Guardrail de custo. |

**A/B (R):**
- Randomizar por **organização** (não por utilizador), com hash estável, para evitar contaminação entre membros da mesma empresa; se a pesquisa for anónima, usar um cookie/sessão estável.
- Fase 1: 10% das organizações durante 2 semanas; depois 50/50; depois 100%.
- Métrica primária: CTR@10 ou contact unlock rate; secundárias: zero-result, reformulação, tempo até ao clique; guardrails: p95, erros, custo.
- Análise: teste de proporções ou bootstrap; não “espiar” todos os dias; definir horizonte e regra de paragem antes de começar. Com 50k pesquisas/mês, o A/B clássico pode não ter potência para efeitos pequenos; usar avaliação offline/interleaving e reservar o A/B para efeitos médios.
- Rollback: flag por organização; se p95 > 800 ms durante 3 dias ou erro > 1%, desligar.
- Logging: tabela `search_events` com `queryHash`, `organizationId`, `locale`, `filters`, `resultCount`, `latencyMs`, `experiment`, `variant`, `clickedId`, `createdAt`; retenção de 90 dias e sem query crua por omissão.

### 10.4 Evitar regressões

1. **Golden set versionado** em `docs/eval/golden-set.v1.json` (ou tabela) e corre no CI contra uma base de dados de fixtures.
2. **Gate:** nDCG@10 não pode cair mais de 2% absoluto vs baseline; nenhuma classe de consulta pode cair mais de 5%.
3. **Matriz por classe:** sinónimos, gralhas, códigos, números, negação, cross-lingual; uma melhoria global pode esconder uma regressão grave numa classe.
4. **Canary:** 10% do tráfego, comparação com lexical; se a métrica primária não subir, não promover.
5. **Drift:** monitorizar distribuição de consultas, zero-result e CTR; alertar se mudar > 20% semana a semana.
6. **Re-embedding:** avaliar o modelo novo offline antes de trocar; nunca trocar o modelo em produção sem dual-run.

---

## 11. Custos e escala

### 11.1 Fórmulas e pressupostos

```text
C_init   = N × 150 / 10^6 × preço_1M
C_re     = 0,20 × N × 150 / 10^6 × preço_1M
C_q      = Q × 15 / 10^6 × preço_1M
C_api_1  = C_init + C_re + C_q
C_api_ss = C_re + C_q

S_vec    = N × (4 × d + 8) / 10^9 GB
S_total  ≈ 2,2 × S_vec
QPS_avg  = Q / (30 × 86 400)
QPS_peak ≈ 5 × QPS_avg
```

Pressupostos: 150 tokens/listagem, 15 tokens/consulta, 20% de re-embedding/mês, pico 5× a média. **E**; ajustar com dados reais.

### 11.2 Custo de API de embeddings

**Cohere Embed 5 Pro @1024, $0,12/M tokens** (19). Valores em USD, steady state (re-embedding + queries); o primeiro mês soma o custo inicial.

| N listagens | Q=10k | Q=100k | Q=1M |
|---:|---:|---:|---:|
| 1 000 | 0,02 | 0,18 | 1,80 |
| 10 000 | 0,05 | 0,22 | 1,84 |
| 100 000 | 0,38 | 0,54 | 2,16 |
| 1 000 000 | 3,62 | 3,78 | 5,40 |

**Custo inicial (uma vez):** 1k $0,02; 10k $0,18; 100k $1,80; 1M $18,00.

**Comparação de modelos, custo inicial (E):**

| Modelo | $/1M | 10k | 100k | 1M |
|---|---:|---:|---:|---:|
| OpenAI 3-small | 0,02 | 0,03 | 0,30 | 3,00 |
| OpenAI 3-large | 0,13 | 0,20 | 1,95 | 19,50 |
| Cohere 5 Pro | 0,12 | 0,18 | 1,80 | 18,00 |
| Gemini 2 | 0,20 | 0,30 | 3,00 | 30,00 |
| Voyage 4 (base) | 0,06 | 0,09 | 0,90 | 9,00 |
| Voyage 4 Large | 0,12 | 0,18 | 1,80 | 18,00 |
| multilingual-e5-small (local) | 0 | 0 | 0 | 0 |

**Conclusão:** o custo de embeddings é irrelevante face à infraestrutura e à engenharia. Não escolher o modelo pelo preço; escolher por qualidade, residência e operação. Na variante local com `multilingual-e5-small`, o custo de API é **$0**; o custo é CPU/tempo de backfill.

### 11.3 Armazenamento/RAM

Ver §7.3. Resumo para 1024 dimensões:

| N | S_payload | S_total (2,2×) | RAM recomendada |
|---:|---:|---:|---:|
| 1 000 | 0,004 GB | 0,01 GB | 1 GB (shared) |
| 10 000 | 0,041 GB | 0,09 GB | 2 GB |
| 100 000 | 0,41 GB | 0,90 GB | 4 GB |
| 1 000 000 | 4,10 GB | 9,03 GB | 16 GB |

Com 1536 dimensões, duplicar aproximadamente: 1M → ~13,5 GB total, RAM 32 GB. Com 384 dimensões (`multilingual-e5-small`), 1M → ~3,4 GB total e 8 GB de RAM; 10k → ~34 MB. É a variante indicada para PC fraco.

### 11.4 TCO com Postgres gerido (Supabase)

Preços Supabase: Pro $25/mês, inclui 8 GB de disco e $10 de crédito de compute; Micro $10, Small $15, Medium $60, Large $110, XL $210 (13). Cálculo **E** com Cohere 5 Pro @1024 e compute recomendado:

| N | Q | API (steady) | Supabase | **Total/mês** | Primeiro mês |
|---:|---:|---:|---:|---:|---:|
| 1 000 | 10k | 0,02 | 30,00 (Small) | **30,02** | 30,04 |
| 1 000 | 100k | 0,18 | 30,00 | **30,18** | 30,20 |
| 1 000 | 1M | 1,80 | 30,00 | **31,80** | 31,82 |
| 10 000 | 10k | 0,05 | 30,00 | **30,05** | 30,23 |
| 10 000 | 100k | 0,22 | 30,00 | **30,22** | 30,40 |
| 10 000 | 1M | 1,84 | 30,00 | **31,84** | 32,02 |
| 100 000 | 10k | 0,38 | 75,00 (Medium) | **75,38** | 77,18 |
| 100 000 | 100k | 0,54 | 75,00 | **75,54** | 77,34 |
| 100 000 | 1M | 2,16 | 75,00 | **77,16** | 78,96 |
| 1 000 000 | 10k | 3,62 | 225,13 (XL) | **228,75** | 246,75 |
| 1 000 000 | 100k | 3,78 | 225,13 | **228,91** | 246,91 |
| 1 000 000 | 1M | 5,40 | 225,13 | **230,53** | 248,53 |

**Engenharia (E):** 12–18 dev-days na Fase 1; a €400/dia, €4 800–7 200 one-time. É o maior componente do TCO, muito acima dos tokens.

**Notas:** na variante local (`multilingual-e5-small`), a coluna de API é $0; o TCO reduz-se ao Postgres. A 10k, Micro ($25) pode chegar para dev; Small ($30) é mais seguro. A 100k, Small ($30) é o mínimo; Medium ($75) dá headroom. A 1M, XL ($225) é o mínimo confortável; 2XL ($410) se o working set real for maior. O disco extra é $0,125/GB acima de 8 GB (13); incluído no cálculo.

### 11.5 Alternativas dedicadas (ordem de grandeza)

| Opção | Entrada | 1M×1024 (E) | Nota |
|---|---:|---:|---|
| Pinecone | $50/mês mínimo (Standard) + $0,33/GB/mês | ~$50–100 | Read/write units à parte (45). |
| Qdrant Cloud | Free 1 GB; Standard usage-based | ~$50–150 | Calculadora; sem preço fixo público (46). |
| Weaviate Cloud | Flex desde $45/mês | ~$100–200 | Preço por dimensões/objetos (47). |
| Zilliz Cloud | Serverless $0; dedicado desde $126/mês | ~$126+ | 5 GB grátis; dedicado (48). |
| Meilisearch/Typesense | Free/paid por memória | ~$50–150 | Configurador; sem preço fixo (40, 50). |

**Conclusão:** para 1M vetores, todas as alternativas ficam na mesma ordem de grandeza ($50–250/mês). A diferença está na operação: pgvector não acrescenta um sistema; as outras acrescentam deploy, backups, monitorização, autenticação e sincronização.

### 11.6 API vs self-hosted

| Critério | API (Cohere/OpenAI/Voyage) | Local (e5-small/BGE-M3/Qwen3) |
|---|---|---|
| Custo a 10k/50k | < $0,25/mês | **$0 de API**; CPU que já tens |
| Custo a 1M/1M | ~$5,40/mês | **$0 de API**; CPU/RAM; GPU opcional |
| Backfill 1M (150M tokens) | ~$18 (Cohere) | e5-small em CPU: horas a dezenas de horas; BGE-M3: mais (E) |
| Data residency | Depende do contrato/região | Dados ficam na infraestrutura |
| Latência | 50–400 ms/query (p50–p95, E) | e5-small ~10–50 ms; BGE-M3 ~50–200 ms (E) |
| Operação | Zero | Serving local, modelo, upgrades, monitoring |
| Lock-in | Modelo/fornecedor | Licença + modelo |

**Recomendação:** API por omissão se houver DPA/região adequada; local se a lei/clientes exigirem ou se a latência/volume justificarem. **Não** misturar modelos no mesmo índice; se mudar de API para local, re-embedar tudo.

---

## 12. Segurança, privacidade e compliance

### 12.1 Riscos e controlos

| Risco | Controlo | Risco residual |
|---|---|---|
| **PII em descrições** enviada a API externa | Allowlist de campos; regex para email/telefone/IBAN/NIF; redação antes de embedar; revisão por amostragem. | Texto livre pode conter PII não detetada; usar modelo local se necessário. |
| **Transferência internacional** (GDPR) | DPA, SCCs, TIA, região UE (OpenAI EU; Cohere/Google a confirmar), ZDR quando disponível. | Decisão legal; não é só técnica. |
| **Inversão de embeddings** | Tratar vetores como dados sensíveis; encrypt at rest; não expor ao cliente; acesso restrito; não permitir queries arbitrárias. | Vec2Text recupera 92% de textos de 32 tokens e 89% de nomes completos em notas clínicas (33); assumir que o vetor é tão sensível como o texto. |
| **Isolamento por tenant** | Filtrar `organizationId` em todas as queries privadas; testes de integração; projeção de campos públicos na pesquisa pública; RLS opcional. | Bug de query pode expor; testes e revisão. |
| **Prompt injection** | Não usar LLM no ranking; se usar, delimitar conteúdo, validar schema, sem ferramentas, tratar listagens como dados não confiáveis (56). | Conteúdo malicioso pode influenciar geração futura; manter LLM fora do caminho crítico. |
| **Chaves de API** | Secret manager/env; rotação; menor privilégio; nunca no cliente; alertas de uso. | Vazamento por log/erro; mascarar. |
| **Abuso/custo** | Rate limit por IP/organização; limite de comprimento; cache; timeout; circuit breaker; orçamento mensal. | Picos legítimos; alertas. |
| **Model supply chain** | Pin de revisão; checksum; licença compatível; fallback local. | Fornecedor muda/deprecia; monitorizar. |
| **Backups** | Incluir embeddings ou poder re-embedar; testar restore; retenção alinhada com a dos dados. | Custo de re-embedding; aceitável. |

**Variante local:** com `multilingual-e5-small`/BGE-M3, não há transferência para APIs externas; o risco de residência desaparece, mas os embeddings continuam a ser dados sensíveis e devem ser protegidos como o texto. Ainda assim, rever PII nas descrições antes de embedar.

**Retenção na OpenAI (F):** por omissão, os dados da API não são usados para treinar modelos; os logs de abuso são retidos até 30 dias. Zero Data Retention/Modified Abuse Monitoring exigem aprovação e contrato (16). Para Cohere/Voyage/Gemini, confirmar retenção e treino no DPA antes de escolher.

### 12.2 GDPR, em linguagem de engenharia

- **Base legal e finalidade:** pesquisa e matching são funcionalidades do serviço; validar com jurista. Não usar descrições para treinar modelos.
- **Minimização:** indexar só o necessário (título, descrição, categoria, atributos públicos). Não indexar contactos, emails, telefones, NIF/IBAN, notas internas ou dados de utilizadores.
- **Subprocessores:** o fornecedor de embeddings é subprocessador; listar no registo, DPA, SCCs (54, 55), avaliação de impacto de transferência.
- **Retenção:** embeddings seguem o ciclo de vida da listagem; apagar com a listagem; backups com retenção definida; jobs falhados com PII redigida.
- **Direitos:** acesso/eliminação via listagem; se o embedding for derivado de dados pessoais, tratar como dado pessoal; documentar.
- **DPIA:** triagem; se houver perfilização ou monitorização sistemática, fazer DPIA. Não é parecer jurídico.

### 12.3 Isolamento por organização

| Contexto | Filtro | Campos |
|---|---|---|
| Pesquisa pública (A) | `status='ACTIVE'`; sem filtro de org | Só públicos: título, descrição, categoria, atributos públicos, organização (nome/slug/localização). **Nunca** contactos. |
| Pesquisa privada / gestão | `offers."organizationId" = $org` | Inclui drafts/pausados do próprio tenant. |
| Matching (B) | `"organizationId"` do lado próprio; candidatos cross-tenant por desenho | Contactos só após `MatchAccess`. |
| Embeddings | `"organizationId"` na tabela; join para filtrar | Texto permitido; sem PII. |

**Teste obrigatório:** criar duas organizações, uma listagem `DRAFT`/`PAUSED` com contacto e outra `ACTIVE`; autenticar como org A e garantir que não vê a listagem privada/contacto de B; garantir que a pesquisa pública não devolve `DRAFT`/`PAUSED`. Correr em CI.

**Pesquisa pública é cross-tenant por desenho.** Isto não viola o isolamento: o requisito é não expor dados privados. O `organizationId` é obrigatório nas queries privadas e no matching; na pesquisa pública, a projeção é que protege.

---

## 13. Riscos, mitigações e rollback

| Risco | Prob. | Impacto | Mitigação | Sinal/trigger |
|---|---|---|---|---|
| **Cold start** (listagem nova sem embedding) | Alta | Médio | Lexical sempre disponível; job imediato; fallback; indicador “a indexar”. | Listagem nova não aparece em pesquisa semântica > 5 min. |
| **Índice stale** (update/delete não propaga) | Média | Alto | Outbox na mesma transação; contentHash; reconciliação noturna; TTL. | Embedding lag > 1 h; hash mismatch. |
| **Drift de modelo** | Média | Alto | Pin de revisão; `modelRevision`; dual-write; avaliação antes de trocar. | Fornecedor anuncia depreciação; queda de nDCG. |
| **Recall collapse com filtros** | Alta | Alto | Pesquisa exata a 10k–100k; iterative scans; filtros dentro do CTE; medir recall. | Top-10 com < 5 resultados para queries filtradas. |
| **Falsos positivos semânticos** | Alta | Médio | Filtros de categoria/atributo; threshold; explicação; não mostrar cosseno como confiança. | Cliques em resultados irrelevantes; feedback. |
| **Custo acima do previsto** | Baixa | Médio | Orçamento, alertas, cache, batch, modelo mais barato. | > 120% do orçamento. |
| **Latência p95** | Média | Alto | Cache de query; modelo local; timeout; fallback lexical; HNSW. | p95 > 600 ms. |
| **Vendor lock-in** | Média | Médio | Guardar texto fonte; re-embedar é barato; interface `EmbeddingProvider`; modelo local. | Preço/termos mudam. |
| **PII/segurança** | Baixa | Crítico | Allowlist, redação, DPA, testes, revisão. | Scan encontra email/telefone. |
| **Regressão de relevância** | Média | Alto | Golden set, CI, canary, A/B, rollback. | nDCG cai > 2%; classe cai > 5%. |

**Rollback (R):**
1. `SEARCH_HYBRID_ENABLED=false` → a pesquisa volta ao lexical; sem migração destrutiva.
2. `SEARCH_VECTOR_ENABLED=false` → o vector deixa de ser chamado; o lexical continua.
3. Parar o worker; jobs ficam `PENDING`; não há perda de dados.
4. Se o modelo novo falhar, `activeModel` volta ao anterior; os embeddings antigos ficam na tabela.
5. Se a migração falhar, as tabelas são aditivas; `DROP TABLE offer_embeddings, need_embeddings, embedding_jobs` não afeta o domínio.
6. Testar o rollback em staging antes do rollout; documentar no runbook.

---

## 14. Alternativas e o que não fazer

### 14.1 Alternativas

| Alternativa | Quando faz sentido | Porque não agora |
|---|---|---|
| **Só lexical (Fase 0)** | Sempre; é o primeiro passo. | Pode não cobrir intenção/cross-lingual. |
| **Meilisearch/Typesense** | Equipa quer search-as-a-service, typo/synonyms out-of-the-box, catálogo < 1M. | Segundo sistema, duplicação, sincronização; o Postgres já chega. |
| **ParadeDB `pg_search`** | BM25 é o gargalo e o Postgres gerido suporta a extensão. | Disponibilidade gerida/versionamento a verificar; mais uma extensão. |
| **Qdrant/Weaviate** | > 1M vetores, > 50 QPS, hybrid/facetas complexas. | Overkill e operação extra para 10k–100k. |
| **Pinecone** | Zero ops e escala global. | Custo mínimo $50/mês, lock-in, segundo sistema. |
| **Elasticsearch/OpenSearch** | Já existe cluster para logs/analytics; precisa de BM25+kNN. | Pesado; não há cluster hoje. |
| **Algolia** | Time-to-market e relevância gerida. | Custo/lock-in; não alinha com “Postgres first”. |
| **LLM reranking** | Depois de retrieval e avaliação maduros. | Custo/latência/não-determinismo; sem dados. |
| **Fine-tuning** | Depois de 100k+ pares rotulados. | Sem dados; overfit. |

### 14.2 O que não fazer

- **Não** usar pesquisa vetorial como único motor: perde códigos, números e negação.
- **Não** indexar contactos, emails, telefones, NIF/IBAN ou notas internas.
- **Não** enviar descrições para APIs externas sem DPA/região/avaliação legal.
- **Não** substituir o matching determinístico; o vector é descoberta, não veredicto.
- **Não** adicionar um vector DB dedicado no lançamento.
- **Não** adicionar Redis/fila/K8s para resolver um problema de 10k listagens.
- **Não** usar LLM para ranquear em tempo real sem avaliação.
- **Não** afinar HNSW antes de medir; começar exato.
- **Não** mostrar “match %” de cosseno como se fosse probabilidade.
- **Não** avançar sem *golden set* e sem owner de relevância.

### 14.3 Caso B — recall semântico no matching

**O que é:** usar embeddings para **aumentar o conjunto de candidatos** antes do scoring determinístico, sem alterar as regras de compatibilidade, cobertura ou confiança.

**Situação atual:** o matching filtra por categoria exata (`src/server/modules/matching/service.ts:191`, `:235`) e só depois pontua. Isto é correto para requisitos duros, mas pode perder candidatos por vocabulário: uma necessidade de “embalagem” pode não encontrar uma oferta que diz “co-packing”; uma necessidade de “maquinação” pode não encontrar “fresagem CNC”. O candidato existe, mas nunca chega ao scorer.

**Desenho proposto (piloto, não MVP):**
1. Embeder a necessidade (título + descrição + categoria + atributos).
2. Procurar top-K ofertas **dentro da mesma categoria** (ou de categorias explicitamente adjacentes, se o negócio aprovar), com filtro de `status='ACTIVE'` e `organizationId != need.organizationId`.
3. Passar os candidatos ao scorer determinístico existente, sem alterar pesos nem regras.
4. Registar quantos matches novos aparecem e se são bons; comparar com o conjunto atual.

**Porque não agora:**
- O matching já tem um filtro de categoria que é uma regra de negócio; relaxá-lo sem dados pode gerar falsos positivos e minar a confiança.
- O caso B reutiliza o pipeline da Fase 1; não precisa de arquitetura nova, mas precisa de avaliação própria (recall de matches conhecidos, precision, contacto).
- A 10k, o conjunto de candidatos por categoria é pequeno; o ganho pode ser marginal face ao lexical/sinónimos.

**Critérios para o piloto:** Fase 1 estável; evidência de matches perdidos por vocabulário (análise de necessidades sem matches); 5–8 dev-days; flag por organização; rollback para o candidato atual. Se não houver evidência, não fazer.

**Caso C — extração/assistência:** embeddings não são a ferramenta certa. Extrair atributos de descrições é um problema de LLM/regras, com custo, latência e risco de erro; está fora deste documento. Se for feito, deve ser assíncrono, com revisão humana e sem bloquear a publicação.

---

## 15. Rollout faseado

> As fases 0/1/2 abaixo são **desta iniciativa de pesquisa**, não as fases 0–6 do [plano de execução](./16-plano-de-execucao.md).

### Fase 0 — Correções lexicais (agora)

**Âmbito:** pesquisa no servidor sobre `offers`/`needs`, FTS pt-PT, `unaccent`, `pg_trgm`, sinónimos por categoria, boosting título/categoria, paginação, logs, *golden set*.

**Pré-requisitos:** nenhum serviço novo; extensões `unaccent`/`pg_trgm`; acesso a dados para o *golden set*.

**Esforço (E):** 5–8 dev-days.

**Estado (2026-11-22, Workstream A):** a Fase 0 está **implementada** ao nível de infraestrutura, contrato e UI; a avaliação de relevância (nDCG) ainda não foi medida.

- Migração `search_lexical`: `unaccent` + `pg_trgm`, função `public.immutable_unaccent(text)`, índices GIN FTS (`title` A, `description` B), trigram do título e índice `status`/`categoryId`/`createdAt` em `offers`/`needs`. `EXPLAIN` confirma o uso dos índices GIN.
- Módulo `src/server/modules/search/`: normalização, stopwords, sinónimos globais e por categoria, `tsquery` seguro, trigram para gralhas, ranking com `ts_rank_cd` + boost de título + recência, paginação por cursor opaco (máx. 200).
- Router público `search.listings({ kind, q, categoryId, cursor, limit, sort })`; DTO sem contactos/`metadata`; apenas `ACTIVE`; filtro de categoria no servidor.
- UI do mercado com debounce, estados de loading/erro/vazio, “carregar mais” e `q`/`category`/`sort` no URL. Filtros JSONB secundários continuam no cliente sobre as páginas carregadas.
- Testes: unitários de normalização/sinónimos/cursor; integração de acentos, gralhas, sinónimos, isolamento `ACTIVE`, categoria, paginação e regressão de contactos.
- **Em falta para fechar os critérios:** golden set e nDCG@10/zero-result/p95 com dados julgados (Workstream B). Sem essa medição, o resultado é “implementado e testado funcionalmente”, não “validado por relevância”.

**Critérios de saída:**
- nDCG@10 ≥ baseline + 15% relativo (ou ≥ 0,60 absoluto).
- Zero-result ≤ 5%.
- p95 ≤ 300 ms.
- Testes de acentos/gralhas/sinónimos a passar.
- Nenhum resultado fora de `ACTIVE` na pesquisa pública.

**Decisão:** 0,60 é o mínimo para a Fase 0 ser útil; 0,65 é o limiar para dispensar a versão completa/API. No MVP, a variante local pode avançar na mesma para testar o vector; se nDCG@10 ≥ 0,65 e zero-result < 2%, não justificar a versão completa.

### Fase 1 — pgvector híbrido (MVP local obrigatório; versão completa condicional)

> **Estado da implementação (2026-11-22):** a variante local está implementada e o pipeline foi executado (500 listagens, 100% de cobertura, $0). A avaliação de relevância está **N/A** por falta de julgamentos humanos; a decisão continua provisória e o ADR 0001 permanece `proposed`. Resultados técnicos e limitações em [17b](./17b-poc-results.md).

**Âmbito:** tabelas de embeddings, provider local, backfill, hybrid RRF, avaliação e feature flag. No MVP em PC fraco, usar `multilingual-e5-small` @384, índice exato e 500–10 000 listagens. A versão completa acrescenta worker/outbox, rollout 10/50/100% e, se necessário, API. **Não inclui** o caso B (recall no matching); esse é um piloto separado, depois da Fase 1.

**Pré-requisitos:** Fase 0 concluída; DPA/região ou modelo local; pgvector disponível no Postgres; compute/RAM; *golden set* de 60 consultas (40 na variante PC fraco); owner de relevância. Para a variante MVP em PC fraco, o modelo é `multilingual-e5-small` local e não há DPA de API.

**Esforço (E):** 12–18 dev-days na versão completa; **8–12 dev-days na variante MVP local** com `multilingual-e5-small`, sem API e com índice exato.

**Critérios de saída:**
- nDCG@10 ≥ 0,65 **ou** +10% relativo sobre Fase 0.
- Recall@10 ≥ 0,80.
- Zero-result ≤ 2%.
- p95 ≤ 600 ms (API) / ≤ 300 ms (local).
- Custo ≤ $50/mês a 10k listagens/50k pesquisas.
- PII: 0 emails/telefones no texto embedado; teste automático.
- Isolamento por organização: testes a passar.
- Rollback por flag testado.
- Nenhuma regressão > 5% numa classe de consulta.

**Decisão:** se falhar, manter lexical e reavaliar apenas B; não insistir “porque a IA é o futuro”.

### Fase 2 — Motor dedicado (só com triggers)

**Triggers (todos ou a maioria):**
- > 1M vetores ativos ou > 5M no total.
- QPS sustentado > 50 (pico > 250).
- p95 > 800 ms após tuning (exato/HNSW/índices).
- Necessidade de hybrid/facetas/multivector que o Postgres não serve bem.
- Equipa de search dedicada e SLA > 99,9%.
- Custo/ops do Postgres gerido desproporcional.

**Âmbito:** Qdrant/Meilisearch/OpenSearch/ParadeDB; dual-run; migração; avaliação; rollback.

**Esforço (E):** 20–30 dev-days.

**Critérios de saída:** p95 < 300 ms no QPS alvo; nDCG@10 não inferior; custo dentro do orçamento; operação documentada.

---

## 16. Questões abertas (precisam de decisão humana)

1. **Orçamento:** quanto estamos dispostos a gastar em API de embeddings + infra + 5–8 dev-days (Fase 0) + 12–18 dev-days (Fase 1)? (Sem isto, a Fase 1 não começa.)
2. **Residência de dados:** exigimos UE apenas? Aceitamos EUA com SCCs? Há clientes que proíbem APIs externas?
3. **Alojamento:** Supabase é a produção? Qual o plano/compute? O pgvector está disponível na versão/região escolhida?
4. **QPS/SLA:** qual o pico real de pesquisas e o p95 aceitável? 50k/mês é o número certo?
5. **Apetite para APIs externas:** Cohere/OpenAI/Voyage ou preferimos local desde o início?
6. **Golden set:** quem são os especialistas de domínio que julgam 60 consultas? Quantas horas podem dedicar?
7. **Público vs autenticado (D30):** a pesquisa pública exige sessão? Isso afeta logs, rate limit e PII.
8. **Matching (B):** aceitamos relaxar a categoria exata para recall semântico? Com que guardrails?
9. **Freshness:** qual o atraso máximo aceitável entre publicar e aparecer na pesquisa semântica? 5 min? 1 h?
10. **Modelo:** depois do PoC, escolher e5-small (MVP local), BGE-M3 (upgrade), Cohere 5 Pro, Voyage 4 Large ou OpenAI 3-large; quem decide e com que critérios?

---

## 17. Referências

> Todas as URLs foram acedidas em **2026-11-19**, salvo indicação em contrário. Versões e preços mudam; confirmar antes de contratar.

1. pgvector. *README* (v0.8.7; HNSW, IVFFlat, halfvec, iterative scans, storage). https://github.com/pgvector/pgvector
2. pgvector. *CHANGELOG* (0.8.7 em 2026-10-01; iterative scans em 0.8.0). https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md
3. PostgreSQL Global Development Group. *PostgreSQL 18 Released* (2025-09-25; 18.7 em 2026-11-12). https://www.postgresql.org/about/news/postgresql-18-released-3142/
4. PostgreSQL 18. *Text Search Controls* (`to_tsvector`, `websearch_to_tsquery`, `ts_rank_cd`). https://www.postgresql.org/docs/18/textsearch-controls.html
5. PostgreSQL 18. *unaccent*. https://www.postgresql.org/docs/18/unaccent.html
6. PostgreSQL 18. *pg_trgm*. https://www.postgresql.org/docs/18/pgtrgm.html
7. PostgreSQL 18. *Function Volatility Categories*. https://www.postgresql.org/docs/18/xfunc-volatility.html
8. PostgreSQL 18. *SELECT* (`FOR UPDATE SKIP LOCKED`). https://www.postgresql.org/docs/18/sql-select.html
9. Prisma. *Unsupported database features (Prisma ORM v7)*. https://www.prisma.io/docs/orm/prisma-schema/data-model/unsupported-database-features
10. Prisma. *Raw queries (Prisma ORM v7)*. https://www.prisma.io/docs/orm/prisma-client/using-raw-sql/raw-queries
11. Next.js. *after* (Next.js 16). https://nextjs.org/docs/app/api-reference/functions/after ; versão local em `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`.
12. Supabase. *pgvector: Embeddings and vector similarity*. https://supabase.com/docs/guides/database/extensions/pgvector
13. Supabase. *Pricing* (Pro $25; compute Micro/Small/Medium/Large/XL). https://supabase.com/pricing
14. OpenAI. *Vector embeddings* (`text-embedding-3-small/large`, MTEB/MIRACL). https://platform.openai.com/docs/guides/embeddings
15. OpenAI. *text-embedding-3-small* (preço $0,02/M; comparação com 3-large $0,13/M). https://developers.openai.com/api/docs/models/text-embedding-3-small
16. OpenAI. *Data controls in the OpenAI platform* (não treina por omissão; logs de abuso até 30 dias; ZDR). https://platform.openai.com/docs/guides/your-data
17. OpenAI. *Data residency* (`/v1/embeddings`; `text-embedding-3-small/large`; EU). https://platform.openai.com/docs/guides/data-residency
18. Cohere. *An Overview of Cohere's Models* (Embed 5 Pro/Fast; 128k; 2048/1536/1024/768/512/256). https://docs.cohere.com/docs/cohere-embed
19. Cohere. *Introducing Embed 5* (2026-09-30; $0,12/M Pro; $0,08/M Fast; self-host). https://cohere.com/blog/embed-5
20. Google. *Embeddings* (Gemini Embedding 2; 8192 tokens; 128–3072 dimensões; abril 2026). https://ai.google.dev/gemini-api/docs/embeddings
21. Google. *Gemini API Pricing* (Embedding 2 $0,20/M; Embedding 001 $0,15/M; paid tier não usado para melhorar produtos). https://ai.google.dev/gemini-api/docs/pricing
22. Voyage AI. *Text Embeddings* (voyage-4-large/4/4-lite; 32k; 1024 default; 256/512/2048). https://docs.voyageai.com/docs/embeddings
23. Voyage AI. *Pricing* (voyage-4-large $0,12/M; voyage-4 $0,06/M; voyage-4-lite $0,02/M). https://docs.voyageai.com/docs/pricing
24. BAAI. *bge-m3* (1024 dims; 8192 tokens; MIT; 100+ idiomas). https://huggingface.co/BAAI/bge-m3
25. Chen et al. *M3-Embedding* (arXiv:2402.03216; MIRACL sem português). https://arxiv.org/abs/2402.03216
26. intfloat. *multilingual-e5-large* (1024 dims; 512 tokens; MIT; 94 idiomas). https://huggingface.co/intfloat/multilingual-e5-large
27. Qwen. *Qwen3-Embedding-0.6B* (1024 dims; 32k; Apache 2.0; MTEB multilingue 64,33). https://huggingface.co/Qwen/Qwen3-Embedding-0.6B
28. Jina AI. *jina-embeddings-v3* (1024 dims; 8192 tokens; CC BY-NC 4.0; 30 idiomas incl. pt). https://huggingface.co/jinaai/jina-embeddings-v3
29. Muennighoff et al. *MTEB: Massive Text Embedding Benchmark* (arXiv:2210.07316). https://arxiv.org/abs/2210.07316
30. Zhang et al. *Making a MIRACL* (arXiv:2210.09984). https://arxiv.org/abs/2210.09984
31. Malkov & Yashunin. *Efficient and robust approximate nearest neighbor search using HNSW graphs* (arXiv:1603.09320). https://arxiv.org/abs/1603.09320
32. Cormack, Clarke & Büttcher. *Reciprocal Rank Fusion outperforms Condorcet and individual rank learning methods* (SIGIR 2009; k=60). https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
33. Morris et al. *Text Embeddings Reveal (Almost) As Much As Text* (arXiv:2310.06816). https://arxiv.org/abs/2310.06816
34. Amazon Science. *From structured search to learning-to-rank-and-retrieve* (2023-03-07). https://www.amazon.science/blog/from-structured-search-to-learning-to-rank-and-retrieve
35. Zalando Engineering. *Search Quality Assurance with AI as a Judge* (2026-03-17). https://engineering.zalando.com/posts/2026/03/search-quality-assurance-with-llm-judge.html
36. Zalando Engineering. *Cross-Lingual End-to-End Product Search with Deep Learning* (2018-02-08). https://engineering.zalando.com/posts/2018/02/search-deep-neural-network.html
37. Algolia. *Get started with NeuralSearch* (hybrid; semantic não normaliza acentos). https://www.algolia.com/doc/guides/ai-relevance/neuralsearch/get-started
38. Algolia. *Como funciona o mecanismo de pesquisa da Algolia* (typo, sinónimos, facet tagging). https://www.algolia.com/pt-br/blog/product/how-algolia-retrieval-engine-works
39. Meilisearch. *Hybrid and semantic search* (`semanticRatio`, reindexação). https://www.meilisearch.com/docs/capabilities/hybrid_search/overview
40. Meilisearch. *v1.37.0* (2026-03-02). https://github.com/meilisearch/meilisearch/releases/tag/v1.37.0
41. Qdrant. *Hybrid Queries* (RRF/DBSF; dense+sparse). https://qdrant.tech/documentation/concepts/hybrid-queries/
42. Weaviate. *Hybrid search* (BM25F + vector; fusão configurável). https://docs.weaviate.io/weaviate/search/hybrid
43. Milvus. *Multi-tenancy* (database/collection/partition/partition key). https://milvus.io/docs/multi_tenancy.md
44. Pinecone. *Hybrid search* (RRF; full-text/sparse/dense). https://docs.pinecone.io/guides/search/hybrid-search
45. Pinecone. *Pricing* (Standard $50/mês mínimo; storage $0,33/GB/mês; read/write units). https://www.pinecone.io/pricing/
46. Qdrant. *Pricing* (free 1 GB; Standard usage-based). https://qdrant.tech/pricing/
47. Weaviate. *Pricing* (Free 100k objetos; Flex desde $45/mês). https://weaviate.io/pricing
48. Zilliz. *Pricing* (free 5 GB; dedicado desde $126/mês). https://zilliz.com/pricing
49. ParadeDB. *Documentation* (`pg_search`; BM25 + vector no Postgres; v0.27.0). https://docs.paradedb.com/
50. Typesense. *Pricing* (clusters por memória; free tier). https://typesense.org/pricing/
51. AWS. *Try semantic search with the Amazon OpenSearch Service vector engine* (2023-08-21; hybrid ~15% NDCG@10, afirmação do fornecedor). https://aws.amazon.com/blogs/big-data/try-semantic-search-with-the-amazon-opensearch-service-vector-engine/
52. Microsoft. *Worten saves 11,000 hours annually with Microsoft Azure OpenAI* (2025-06-23; pesquisa interna de documentação, não e-commerce). https://www.microsoft.com/en/customers/story/24385-worten-azure-openai
53. AIMultiple. *Embedding Models: 25 Models Benchmarked for Retrieval* (2026-10-01; 200 queries; nDCG@10). https://aimultiple.com/embedding-models
54. União Europeia. *Regulamento (UE) 2016/679 (GDPR)*. https://eur-lex.europa.eu/eli/reg/2016/679/oj
55. União Europeia. *Decisão de Execução (UE) 2021/914 — cláusulas contratuais-tipo (SCCs)*. https://eur-lex.europa.eu/eli/dec_impl/2021/914/oj
56. OWASP. *LLM01: Prompt Injection* (GenAI Security Project). https://genai.owasp.org/llmrisk/llm01-prompt-injection/
57. PostgreSQL. *contrib/unaccent/unaccent--1.1.sql* (definição `LANGUAGE C STABLE`; verificado também na imagem `postgres:18-alpine` local). https://github.com/postgres/postgres/blob/master/contrib/unaccent/unaccent--1.1.sql
58. OpenAI. *New embedding models and API updates* (2024-01-25; MTEB 62,3/64,6; MIRACL 44,0/54,9). https://openai.com/index/new-embedding-models-and-api-updates/
59. Enevoldsen et al. *MMTEB: Massive Multilingual Text Embedding Benchmark* (arXiv:2502.13595; ICLR 2025). https://arxiv.org/abs/2502.13595
60. intfloat. *multilingual-e5-small* (384 dims; 512 tokens; 117M params; MIT; 94 idiomas; ONNX). https://huggingface.co/intfloat/multilingual-e5-small

---

## 18. Documentos relacionados

- [17a — Plano de PoC de vector search](./17a-vector-search-poc.md)
- [ADR 0001 — Vector search](./adr/0001-vector-search.md)
- [05 — Funcionalidades](./05-funcionalidades.md) (F-DISC-03, F-DISC-04, F-AI-06)
- [08 — Matching](./08-matching.md)
- [10 — Segurança](./10-seguranca.md)
- [12 — Decisões abertas](./12-decisoes-abertas.md) (D16, D18, D19)
- [16 — Plano de execução](./16-plano-de-execucao.md)
