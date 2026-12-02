# Avaliação do sinal semântico no matching

O matching offer↔need continua **rule-based** (`src/server/modules/matching/score.ts`). Este harness existe para medir, com julgamentos humanos, se o cosine dos embeddings acrescenta precisão antes de ligar o sinal em produção.

Não altera o matching, não persiste scores e não inventa julgamentos.

## O que o script faz

`scripts/eval-matching.ts`:

1. Carrega offers e needs `ACTIVE` (mesma categoria, organizações diferentes).
2. Calcula o `scorePair` atual para cada par.
3. Lê os embeddings já guardados (`offer_embeddings`/`need_embeddings`, filtrados por modelo e dimensões).
4. Calcula o cosine de cada par e exporta uma folha de rotulagem (CSV) com a união dos melhores pares por regra e por semântica.
5. Com `--labels`, calcula nDCG@k por listagem para quatro sistemas:
   - `rule` — `rankingScore` atual;
   - `semantic` — cosine puro;
   - `blended` — `rule * (1 - w) + cosine * w` (default `w = 0.15`);
   - `tiebreak` — o comparador de produção: regra primeiro, cosine só em empate exato do `rankingScore`.

O `blended` é apenas uma hipótese de trabalho. O `tiebreak` é o que está implementado atrás de `MATCHING_SEMANTIC_ENABLED`.

## Pré-requisitos

Embeddings atualizados no modelo ativo (`EMBEDDING_MODEL`):

```bash
pnpm tsx scripts/embedding-worker.ts --once
```

O script avisa se a cobertura for zero ou parcial.

## Exportar candidatos para rotulagem

```bash
pnpm tsx scripts/eval-matching.ts \
  --category producao-cnc,armazenagem,equipamento \
  --exclude-org E2E \
  --max-listings 100 \
  --per-listing 5 \
  --max-pairs 500 \
  --csv docs/eval/matching-pairs.csv \
  --json-out docs/eval/matching-candidates.json
```

`--category` aceita IDs ou slugs separados por vírgulas; `--exclude-org` exclui organizações cujo nome contenha o termo (case-insensitive), útil para tirar dados de E2E/teste do catálogo.

Colunas do CSV:

`pairId, category, offerId, offerTitle, offerAttributes, needId, needTitle, needAttributes, ruleRanking, ruleCompatibility, ruleCoverage, cosine, blended, label`

Os atributos vão em JSON para permitir julgar capacidade/materiais/certificações sem consultar a base de dados.

Preencher `label` com a escala:

- **3** — par ideal: cumpre os requisitos e seria uma boa correspondência;
- **2** — relevante, com falhas não críticas;
- **1** — adjacente; útil para explorar, mas não responde;
- **0** — irrelevante ou incompatível (ex.: capacidade insuficiente, temperatura errada, certificação em falta).

Julgar **cego ao sistema** (não olhar para `ruleRanking`/`cosine` enquanto se rotula). Congelar o CSV e o conjunto de listagens; não alterar depois de ver métricas.

## Calcular métricas

Converter o CSV num ficheiro de labels:

```json
{
  "version": "matching-labels.v1",
  "labels": [
    { "pairId": "<offerId>:<needId>", "rel": 2 },
    { "offerId": "<offerId>", "needId": "<needId>", "rel": 0 }
  ]
}
```

```bash
pnpm tsx scripts/eval-matching.ts \
  --labels docs/eval/matching-labels.json \
  --k 5 \
  --semantic-weight 0.15 \
  --json-out docs/eval/matching-report.json
```

O relatório mostra nDCG médio por offer e por need, o número de listagens avaliadas e o uplift do `tiebreak` sobre o `rule`. Um uplift positivo pequeno com `n` baixo não é evidência suficiente.

## Primeiro run real (30/11/2026)

Backfill local com `multilingual-e5-small`: 137 offers e 51 needs ativas com embedding (100% de cobertura). No recorte real das três categorias (CNC, Armazenagem, Equipamento), excluindo E2E: 45 offers, 26 needs e 233 pares candidatos.

Observação qualitativa, antes de labels:

- O cosine é comprimido (0.86–0.98 mesmo para pares diferentes) e **não distingue capacidade suficiente de insuficiente**.
- Os pares com maior cosine e `ruleRanking = null` eram precisamente falhas duras: oferta de 600 un/mês vs necessidade de 4000, ou gerador vs compressor.
- Ou seja: usar cosine para **resgatar** candidatos que as regras excluíram produziria falsos positivos caros.

Pré-rotulagem provisória por rubric de atributos (cega a `ruleRanking`/`cosine`, 233 pares; 30 offers e 16 needs com pelo menos um label):

| Sistema | nDCG@5 offers | nDCG@5 needs |
|---|---|---|
| `rule` | 1.000 | 1.000 |
| `semantic` | 0.830 | 0.852 |
| `tiebreak` | 1.000 | 1.000 |

Uplift do `tiebreak` sobre `rule`: **0**. Isto **não é evidência final** — o rubric usa os mesmos atributos duros que as regras, pelo que favorece `rule` por construção. Mas confirma que o cosine sozinho é pior e que o desempate não introduz regressão neste conjunto.

Conclusão de desenho: o sinal semântico fica limitado a **desempate entre pares com o mesmo `rankingScore`**. A flag fica `false` até haver labels humanos independentes que mostrem uplift.

## Flag de produção

```bash
MATCHING_SEMANTIC_ENABLED=false
```

Quando `true`, `listMatches` calcula o cosine dos pares que já passaram as regras e usa-o apenas para ordenar empates exatos de `rankingScore`. Não altera `compatibilityScore`, `coverageScore` nem exclui/inclui candidatos. Sem embeddings, a ordem fica inalterada.

## Regras

- **Nunca** inventar labels, IDs ou métricas.
- O conjunto de labels deve incluir tanto o topo do ranking por regras como pares com `ruleRanking = null` que o cosine põe no topo. Esses últimos servem para confirmar que **não** devem ser resgatados, não para os promover.
- Só ligar `MATCHING_SEMANTIC_ENABLED` se o desempate melhorar o nDCG com labels de mais de um(a) julgador(a) e em mais de uma categoria.
- Constraints continuam simbólicos: capacidade, temperatura, certificações, datas e requisitos obrigatórios nunca passam a depender do cosine.
- Guardar o modelo (`EMBEDDING_MODEL`/revisão) junto do relatório; scores semânticos não são comparáveis entre modelos.
