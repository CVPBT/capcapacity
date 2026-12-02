# 20 — Redesign visual: direção, tokens e páginas

> **Data:** 2026-11-25. **Estado:** implementado e validado a 1440/390.
> **Fonte de verdade dos tokens:** [`src/app/globals.css`](../src/app/globals.css).
> Este documento substitui a leitura de cor/tipografia do [14 — Design system](./14-design-system.md) onde houver divergência.

---

## 1. Direção

Mantém-se a base **industrial, técnica e editorial**, mas com uma linguagem mais clara e menos “card soup”:

- **Névoa + grafite + teal + âmbar.** O azul-aço e o verde-sinal deram lugar a uma base verde-acinzentada, tinta grafite, ação teal e âmbar para correspondência/destaque.
- **Menos caixas, mais linhas.** Listas e relatórios usam divisórias, colunas e hierarquia tipográfica; cartões ficam reservados para objetos discretos.
- **Títulos maiores e labels mais calmas.** `text-display` e `text-h1` são maiores; `label-tech` deixa de ser maiúsculas com tracking largo e passa a ser um label sóbrio.
- **Rodapé em grafite.** O footer fecha a página como uma faixa de documento, não como mais um cartão.

## 2. Paleta

| Token | Uso |
|---|---|
| `--background` (`mist-50`) | fundo da página, verde-acinzentado muito claro |
| `--surface` (papel) | cartões, header, inputs |
| `--surface-subtle` (`mist-100`) | hover, faixas, skeletons |
| `--foreground` (`graphite-900`) | texto principal |
| `--muted-foreground` (`slate-500`) | texto secundário |
| `--primary` (`teal-500`) | ações, links, estrutura |
| `--primary-hover` (`teal-600`) | hover de ações |
| `--accent` (`amber-500`) | correspondência, destaque, “melhor match” |
| `--accent-subtle` | fundo de destaque |
| `--success` (`green-600`) | estados ativos/publicados |
| `--warning` (`amber-700`) | pausa/aviso |
| `--danger` (`red-600`) | erro/destrutivo |
| `--footer` (`graphite-900`) | rodapé inverso |

Contraste verificado com `pnpm design:contrast`: todos os pares de texto passam AA (4.5:1); contornos de input e foco passam 3:1.

## 3. Tipografia

| Papel | Token | Nota |
|---|---|---|
| Display | `text-display` | `clamp(2.75rem, 6.2vw, 4rem)`, `line-height: 0.96`, tracking `-0.01em` |
| H1 | `text-h1` | `clamp(2.25rem, 4.4vw, 2.875rem)`, `line-height: 1.02` |
| H2 | `text-h2` | `clamp(1.625rem, 2.6vw, 2rem)` |
| H3 | `text-h3` | `1.375rem`, `line-height: 1.25` |
| Corpo | `--text-body` | 16px / 1.6 |
| Label | `.label-tech` | 12px / 600, tracking `0.01em`, sem uppercase forçado |

Fontes: **Archivo** (display/títulos) + **IBM Plex Sans** (UI/texto), via `next/font`.

## 4. Páginas redesenhadas

| Página | Mudança |
|---|---|
| **Home** | Hero editorial com imagem B&W, diagrama de fluxo simplificado, sem métricas inventadas, categorias em lista, CTA em faixa escura |
| **Mercado** | Área reservada a utilizadores autenticados; toolbar com pesquisa/contagem/ordenação; filtros em painel técnico (desktop) e sheet (mobile); resultados em **linhas de catálogo**, não grelha de cartões |
| **Detalhe** | Atributos em ficha técnica (`dl` com divisórias), contacto no painel lateral e CTA mobile; empresa e similares com hierarquia mais calma |
| **Correspondências** | Resumo em faixa única, filtro como toolbar, cada match é um **relatório**: título/empresa, medidas, contacto lateral, fatores em `<details>` e ações discretas |
| **Publicar** | Painel de operação numerado (01/02), quota com barra e CTA, sem dois cartões de marketing |
| **Empresa** | Dashboard, listas de ofertas/necessidades, perfil e equipa com menos cartões e mais linhas/estados |
| **Auth / admin / legal** | Formulários de autenticação centrados e sem painel lateral; admin com tabelas/painéis mais legíveis, footer escuro |

## 5. Regras para novas páginas

1. Usar tokens semânticos; não escrever hex.
2. Uma hierarquia por ecrã: um cabeçalho, uma ação primária, o resto por contorno/espaço.
3. Listas de objetos usam divisórias e colunas; cartões só quando há elevação real.
4. `label-tech` é um label funcional, não decoração repetida acima de cada secção.
5. Contacto e ações destrutivas têm confirmação/estado explícito.
6. Verificar 1440 e 390; zero overflow horizontal; alvos de toque ≥ 44px nos controlos principais.
7. Atualizar `messages/pt.json` e `messages/en.json` em conjunto.

## 6. Validação

| Verificação | Resultado |
|---|---|
| `pnpm lint` | ✅ |
| `pnpm typecheck` | ✅ |
| `pnpm test` | ✅ 158 testes |
| `pnpm test:integration` | ✅ 48 testes |
| `pnpm build` | ✅ |
| `pnpm test:e2e` | ✅ 30/30 |
| `pnpm design:contrast` | ✅ AA |
| 1440 / 390 | ✅ sem overflow; mercado, matches, publish e detalhe revistos |

## 7. Documentos relacionados

- [14 — Design system](./14-design-system.md) (base histórica; ver nota de atualização)
- [19 — Melhorias de UX e dados](./19-melhorias-ux-dados.md)
- [09 — Frontend](./09-frontend.md)
