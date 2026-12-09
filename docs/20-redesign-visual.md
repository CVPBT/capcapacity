# 20 — Redesign visual: direção, tokens e páginas

> **Data:** 2026-11-25 (revisão de 2026-12-04 para alinhar a app com o site público).
> **Estado:** implementado e validado a 1440/390.
> **Fonte de verdade dos tokens:** [`src/app/globals.css`](../src/app/globals.css).
> Este documento substitui a leitura de cor/tipografia do [14 — Design system](./14-design-system.md) onde houver divergência.

---

## 1. Direção

Mantém-se a base **industrial, técnica e editorial**, agora partilhada com o site público:

- **Navy + azul + ciano.** O fundo névoa-azulado, o texto navy e as ações em azul; o ciano é o sinal de energia/correspondência e o azul forte fica reservado para labels sobre fundo claro.
- **Menos caixas, mais linhas.** Listas e relatórios usam divisórias, colunas e hierarquia tipográfica; cartões ficam reservados para objetos discretos.
- **Títulos maiores e labels técnicas.** A escala de display/H1/H2 é maior; `label-tech` passa a mono, maiúsculas e tracking largo.
- **Rodapé navy.** O footer fecha a página como uma faixa de documento, em `#07182d`, com a marca em inverso.
- **Shell de 82rem.** Header e conteúdo usam a mesma largura máxima do site público; o header fica sticky com blur ligeiro.

## 2. Paleta

| Token | Uso |
|---|---|
| `--background` (`mist-50`) | fundo da página, azul-cinza muito claro |
| `--surface` (papel) | cartões, header, inputs |
| `--surface-subtle` (`mist-100`) | hover, faixas, skeletons |
| `--foreground` (`graphite-900`) | texto principal |
| `--muted-foreground` (`slate-500`) | texto secundário |
| `--primary` (`blue-500`) | ações, links, estrutura |
| `--primary-hover` (`blue-600`) | hover de ações |
| `--accent` (`cyan-400`) | correspondência, destaque, “melhor match” |
| `--accent-strong` (`blue-400`) | labels e texto de destaque sobre fundo claro |
| `--accent-subtle` (`cyan-100`) | fundo de destaque |
| `--success` (`green-600`) | estados ativos/publicados |
| `--warning` (`amber-500`) | pausa/aviso |
| `--danger` (`red-600`) | erro/destrutivo |
| `--footer` (`#07182d`) | rodapé inverso |

Contraste verificado com `pnpm design:contrast`: todos os pares de texto passam AA (4.5:1); contornos de input e foco passam 3:1.

## 3. Tipografia

| Papel | Token | Nota |
|---|---|---|
| Display | `text-display` | `clamp(3rem, 6.4vw, 5.5rem)`, `line-height: 0.94`, tracking `-0.015em` |
| H1 | `text-h1` | `clamp(2.5rem, 5vw, 3.5rem)`, `line-height: 0.98` |
| H2 | `text-h2` | `clamp(1.875rem, 3.2vw, 2.5rem)` |
| H3 | `text-h3` | `1.375rem`, `line-height: 1.25` |
| Corpo | `--text-body` | 16px / 1.6 |
| Label | `.label-tech` | IBM Plex Mono, 11px / 500, uppercase, tracking `0.1em` |

Fontes: **Barlow Condensed** (display/títulos) + **Source Sans 3** (UI/texto) + **IBM Plex Mono** (labels/código), via `next/font`.

## 4. Páginas redesenhadas

| Página | Mudança |
|---|---|
| **Site público** | Hero navy com imagem industrial, diagrama de fluxo, preview de correspondência, casos de uso, FAQ e contacto |
| **Shell da app** | Header sticky de 72px com blur, conteúdo a 82rem e footer navy com marca inversa |
| **Mercado** | Área reservada a utilizadores autenticados; toolbar com pesquisa/contagem/ordenação; filtros em painel técnico (desktop) e sheet (mobile); resultados em **linhas de catálogo**, não grelha de cartões |
| **Detalhe** | Atributos em ficha técnica (`dl` com divisórias), contacto no painel lateral e CTA mobile; empresa e similares com hierarquia mais calma |
| **Correspondências** | Resumo em faixa única, filtro como toolbar, cada match é um **relatório**: título/empresa, medidas, contacto lateral, fatores em `<details>` e ações discretas |
| **Publicar** | Painel de operação numerado (01/02), quota com barra e CTA, sem dois cartões de marketing |
| **Empresa** | Dashboard, listas de ofertas/necessidades, perfil e equipa com menos cartões e mais linhas/estados |
| **Auth / admin** | Formulários de autenticação centrados e sem painel lateral; admin com tabelas/painéis mais legíveis, footer escuro |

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
| `pnpm test` | ✅ 224 testes (2026-12-04) |
| `pnpm build` | ✅ |
| `pnpm design:contrast` | ✅ AA |
| `pnpm test:integration` / `pnpm test:e2e` | não reexecutados nesta alteração visual |
| 1440 / 390 | ✅ sem overflow; shell, dashboard, mercado, detalhe, matches, perfil e admin revistos |

## 7. Documentos relacionados

- [14 — Design system](./14-design-system.md) (base histórica; ver nota de atualização)
- [19 — Melhorias de UX e dados](./19-melhorias-ux-dados.md)
- [09 — Frontend](./09-frontend.md)
