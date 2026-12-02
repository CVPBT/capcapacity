# Avaliação da pesquisa (golden set)

> Avaliação do sinal semântico no matching offer↔need: [matching.md](./matching.md).

`golden-set.v1.json` é o conjunto canónico da variante local (PC fraco): **40 consultas**, 5 por classe (`synonym`, `typo_accent`, `code`, `number_unit`, `negation`, `intent`, `cross_lingual`, `category`).

## Estado dos julgamentos

O campo `judgments` está **vazio de propósito**. Nenhum julgamento de relevância foi inventado. Sem julgamentos humanos:

- `nDCG@10`, `recall@10` e `MRR` são reportados como **N/A**;
- continuam a ser medidas latência p50/p95, zero-result, cobertura e contagem de resultados;
- o resultado do PoC é **provisório**, não aprovado — o ADR 0001 continua `proposed`.

## Como julgar

1. Correr o backfill e o harness (ver abaixo).
2. Recolher a **união dos top 20** de lexical, vector e híbrido por consulta (o harness permite exportar CSV/JSON).
3. Julgar cego ao sistema, com a escala 0–3:
   - **3** — cumpre todos os requisitos obrigatórios (`mustHave`) e é uma boa resposta;
   - **2** — relevante, falha um requisito não crítico;
   - **1** — adjacente; pode ajudar a explorar, mas não responde;
   - **0** — irrelevante ou incompatível (ex.: “com no frost” para “sem no frost”).
4. Preencher `judgments` com `{ "listingId": "...", "rel": 0-3, "judge": "iniciais" }`.
5. 20% das consultas devem ser julgadas por duas pessoas e adjudicadas.
6. Não alterar as consultas depois de ver resultados; congelar a versão.

Consultas sem corpus relevante (ex.: `equipamento de laboratório`, `tratamento de superfície`) devem ficar sem julgamentos e são excluídas do recall, não contadas como zero.

## Comandos

Backfill idempotente (modelo local, custo $0):

```bash
pnpm tsx scripts/backfill-embeddings.ts \
  --limit 500 \
  --batch 8 \
  --model multilingual-e5-small \
  --max-usd 0 \
  --report docs/eval/backfill-report.json
```

Avaliação (offers; o corpus de avaliação são ofertas `ACTIVE`):

```bash
pnpm tsx scripts/eval-search.ts \
  --queries docs/eval/golden-set.v1.json \
  --systems lexical,vector,hybrid \
  --model multilingual-e5-small \
  --k 10 \
  --csv docs/eval/poc-run.csv \
  --json-out docs/eval/poc-run.json
```

O harness imprime métricas por sistema, por classe e por consulta, com IC 95% bootstrap (1 000 reamostragens) quando há julgamentos. Zero-result e latência são sempre medidos.

## Regras

- **Nunca** inventar julgamentos, IDs ou métricas.
- **Nunca** comparar modelos diferentes misturados no mesmo índice; o `model` faz parte do filtro.
- Guardar a versão do golden set e o relatório (`docs/17b-poc-results.md`).
- A decisão go/no-go segue os critérios do [documento 17 §15](../17-pesquisa-vector-search.md#15-rollout-faseado) e do [17a §7](../17a-vector-search-poc.md#7-métricas-e-análise).
