# 25 — Contrato de Intermediação (página legal)

> **Estado:** implementado.
> **Versão do contrato:** `1.0` (`MANAGED_DEALS_TERMS_VERSION`).
> **Fonte:** `CapCapacity — Contrato de Intermediação`, versão 1.0, dezembro de
> 2026.

---

## 1. Objetivo

Apresentar na app privada o Contrato de Intermediação da CapCapacity: o acordo
entre a plataforma e a Empresa Aderente que regula o acesso às correspondências,
aos detalhes e contactos das oportunidades e a comissão devida por cada Acordo.

A página é uma versão editorial e imprimível do contrato. A aceitação
vinculativa continua a ser registada na página da empresa, em
`/[locale]/company/contract`, com organização, utilizador, data e versão.

## 2. Rota e acesso

- Rota: `/[locale]/legal/managed-deals`
- Ficheiro: `src/app/[locale]/(app)/legal/managed-deals/page.tsx`
- Shell autenticado: o layout `(app)` exige sessão.
- `noIndex` via `noIndexMetadata` e pelo layout `(app)`.
- Conteúdo em PT e EN, sempre por `next-intl`.
- O proxy mantém a exceção para `/legal/managed-deals` e a rota em
  `PROTECTED_SEGMENTS`.

## 3. Estrutura da página

- Hero com título, descrição, badge de versão em vigor, versão, data e botão de
  impressão.
- Faixa «Em resumo» com os quatro números do contrato: comissão de 5%, 45 dias
  para comunicar, 15 dias para confirmar e 30 dias para pagar.
- Índice lateral sticky no desktop e disclosure nativo no mobile.
- Considerandos e dez cláusulas em cartões, com âncoras estáveis.
- Tabela de prazos da cláusula 6.ª.
- Declaração de aceitação com CTA para o contrato da empresa.
- Estilos de impressão para esconder navegação e simplificar os cartões.

Âncoras, por ordem:

| # | Âncora | Conteúdo |
|---|---|---|
| 1 | `#recitals` | Considerandos A–C |
| 2 | `#parties` | Partes e definições |
| 3 | `#object` | Objeto e papel da plataforma |
| 4 | `#liability` | Responsabilidade e disputas |
| 5 | `#commission` | Comissão de 5% |
| 6 | `#discount` | Desconto de 0,5 p.p. por avaliação |
| 7 | `#payment` | Comunicação (45 dias), confirmação (15) e pagamento (30) |
| 8 | `#breach` | Incumprimento e juros de mora |
| 9 | `#data` | Dados e confidencialidade |
| 10 | `#duration` | Duração e alterações |
| 11 | `#law` | Lei aplicável e foro |
| 12 | `#acceptance` | Declaração de aceitação |

## 4. Conteúdo e versionamento

- A cópia legal vive em `messages/pt.json` e `messages/en.json`, na namespace
  `ManagedDealsTerms`.
- `src/features/deals/terms/sections.ts` fixa a ordem, as âncoras e a forma dos
  blocos; não contém texto legal.
- `MANAGED_DEALS_TERMS_VERSION` em `src/server/modules/deals/terms.ts` é a
  versão usada na aceitação. Subir a versão invalida contratos aceites com a
  versão anterior e obriga a nova assinatura.
- A versão atual é `1.0`, alinhada com o documento de dezembro de 2026.

## 5. Ficheiros

| Ficheiro | Papel |
|---|---|
| `src/app/[locale]/(app)/legal/managed-deals/page.tsx` | Rota e metadata |
| `src/features/deals/terms/managed-deals-terms-page.tsx` | Renderer editorial |
| `src/features/deals/terms/sections.ts` | Tipos, ordem e âncoras |
| `src/features/deals/terms/terms-table-of-contents.tsx` | Índice sticky/mobile |
| `src/features/deals/terms/print-terms-button.tsx` | Impressão |
| `src/server/modules/deals/terms.ts` | Versão do contrato |
| `messages/{pt,en}.json` | Cópia legal e labels |

## 6. Verificação

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm test:integration` (inclui os gates de contrato)
- Revisão visual a 1440 e 390, incluindo impressão/PDF.
