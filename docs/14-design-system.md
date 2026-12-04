# 14 — Fundação visual

> **Atualização 2026-12-04:** a app alinhou o design system com o site público
> redesenhado: **navy/azul/ciano**, escala tipográfica maior, `label-tech` em
> mono e shell de 82rem. Ver [20 — Redesign visual](./20-redesign-visual.md).
> A fonte de verdade continua a ser `src/app/globals.css`; a tabela de cores
> abaixo descreve a fundação histórica.

> **Atualização 2026-11-25:** o redesign visual mudou os primitivos de
> aço/azul/verde para **névoa/grafite/teal/âmbar**, aumentou a escala de
> display e alterou o footer para grafite. Ver [20 — Redesign visual](./20-redesign-visual.md).

> Tokens, tipografia, ritmo e estados da interface. A fonte de verdade é
> `src/app/globals.css`; este documento explica as decisões e as regras de uso.

---

## 1. Direção

**Industrial, técnico e editorial.** A plataforma é um mercado de capacidade
produtiva, não um produto de consumo: a linguagem visual aproxima-se de
documentação técnica, sinalética de fábrica e grelhas editoriais. A confiança
vem da clareza, do contraste e da consistência, não de efeitos.

- **Personalidade:** precisa, sóbria, operacional, contemporânea.
- **Referências:** documentação industrial, planeamento de produção, catálogos
  técnicos, sinalética de armazém.
- **Evitar:** roxo e gradientes genéricos, glassmorphism, cantos muito
  arredondados, sombras difusas, excesso de micro-labels, ilustrações
  decorativas, dark mode nesta fase.

O azul-aço profundo é a cor de ação e de estrutura. O verde-sinal é reservado
para disponibilidade, correspondência e confirmação. O verde nunca é usado como
texto sobre fundo claro; para texto de sucesso usa-se `--success`.

---

## 2. Paleta (OKLCH + sRGB)

| Token | OKLCH | Hex | Uso |
|---|---|---|---|
| `--background` | `oklch(0.982 0.003 240)` | `#f7f9fb` | fundo da página |
| `--surface` | `oklch(1 0 0)` | `#ffffff` | cartões, header, inputs |
| `--surface-subtle` | `oklch(0.958 0.006 240)` | `#eef2f5` | hover, faixas, skeletons |
| `--foreground` | `oklch(0.235 0.018 250)` | `#181f26` | texto principal |
| `--muted-foreground` | `oklch(0.485 0.014 250)` | `#596067` | texto secundário |
| `--primary` | `oklch(0.4 0.075 243)` | `#1e4c6d` | ações, links, estrutura |
| `--primary-hover` | `oklch(0.345 0.075 243)` | `#0c3d5d` | hover de ações |
| `--primary-foreground` | `oklch(0.985 0.003 240)` | `#f8fafc` | texto sobre primário |
| `--primary-muted` | `oklch(0.82 0.02 240)` | `#b9c6d0` | texto secundário sobre primário |
| `--accent` | `oklch(0.79 0.16 148)` | `#69d67e` | sinal, disponibilidade, CTA de destaque |
| `--accent-foreground` | `oklch(0.22 0.045 150)` | `#09200f` | texto sobre o sinal |
| `--accent-subtle` | `oklch(0.96 0.045 148)` | `#defbe1` | fundo de correspondência |
| `--success` | `oklch(0.49 0.11 154)` | `#1d7242` | texto/ícone de sucesso |
| `--success-subtle` | `oklch(0.955 0.038 154)` | `#ddf8e5` | badge ativo/publicado |
| `--warning` | `oklch(0.5 0.11 72)` | `#895700` | texto/ícone de aviso |
| `--warning-subtle` | `oklch(0.962 0.045 85)` | `#fff1d1` | badge em pausa |
| `--danger` | `oklch(0.5 0.18 27)` | `#b32322` | erro, destrutivo |
| `--danger-subtle` | `oklch(0.958 0.03 27)` | `#ffeae6` | fundo de erro |
| `--border` | `oklch(0.885 0.006 245)` | `#d6dadd` | divisórias decorativas |
| `--border-strong` | `oklch(0.78 0.01 245)` | `#b2b8bd` | contornos de ênfase |
| `--input` | `oklch(0.65 0.012 245)` | `#899096` | contorno de campos (3:1) |
| `--ring` | `oklch(0.47 0.075 243)` | `#325f82` | foco visível |

### Contraste AA

Verificação reproduzível: `pnpm design:contrast`.

| Par | Rácio | Mínimo |
|---|---:|---:|
| Texto / fundo | 15.82 | 4.5 |
| Texto / superfície | 16.65 | 4.5 |
| Texto muted / fundo | 6.07 | 4.5 |
| Texto muted / superfície | 6.39 | 4.5 |
| Texto sobre primário | 8.75 | 4.5 |
| Primário / fundo | 8.68 | 4.5 |
| Texto sobre acento | 9.38 | 4.5 |
| Texto suave sobre primário | 5.25 | 4.5 |
| Sucesso / fundo sucesso | 5.28 | 4.5 |
| Aviso / fundo aviso | 5.47 | 4.5 |
| Perigo / fundo perigo | 5.70 | 4.5 |
| Contorno de input / superfície | 3.23 | 3.0 |
| Anel de foco / superfície | 6.76 | 3.0 |

---

## 3. Tipografia

| Papel | Fonte | Pesos | Variável |
|---|---|---|---|
| Display e títulos | **Archivo** | 500, 600, 700 | `--font-display-brand` |
| Texto e UI | **IBM Plex Sans** | 400, 500, 600 | `--font-body-brand` |

Ambas são carregadas com `next/font/google` e auto-hospedadas no build. O
`<html>` recebe as duas variáveis; o resto da aplicação usa `font-sans` e
`font-display` / `font-heading`.

| Token | Tamanho | Linha | Tracking |
|---|---|---|---|
| `text-display` | `clamp(2.5rem, 5.5vw, 3.5rem)` | 1.02 | -0.035em |
| `text-h1` | `2.5rem` | 1.08 | -0.03em |
| `text-h2` | `1.75rem` | 1.16 | -0.022em |
| `text-h3` | `1.25rem` | 1.3 | -0.012em |
| `text-body` | `1rem` | 1.6 | 0 |
| `text-small` | `0.875rem` | 1.5 | 0 |
| `text-label` | `0.75rem` | 1.2 | 0.08em, uppercase |

Regras: medidas de leitura até ~65ch; `text-wrap: balance` em títulos e
`text-wrap: pretty` em parágrafos; labels em maiúsculas só quando identificam
um campo ou estado, nunca como decoração acima de cada secção.

---

## 4. Espaço, raios e sombras

- Base de **4px**. Grelha de 12 colunas, contentor máximo de **78rem**.
- Gutters: `clamp(1.25rem, 4vw, 2rem)`.
- Secções: `clamp(4.5rem, 8vw, 7rem)` de padding vertical.
- Header: **64px**, links numa única linha a partir de `lg`.

| Raio | Valor | Uso |
|---|---:|---|
| `rounded-sm` | 4px | badges, tags |
| `rounded-md` | 6px | botões, inputs, selects |
| `rounded-lg` | 8px | cartões, painéis |
| `rounded-xl` | 12px | overlays e blocos maiores |

Sombras são tintadas a tinta (`oklch(0.235 0.018 250 / …)`), nunca preto puro:
`shadow-xs` para cartões, `shadow-sm` para elevação ligeira, `shadow-md` para
menus e overlays. A hierarquia faz-se primeiro por contorno e superfície.

---

## 5. Componentes e estados

- **Header público:** 64px, marca, navegação, idioma, entrar e criar conta.
  Abaixo de `lg` a navegação passa para um menu nativo `<details>`.
- **Botões:** alturas 40px (default), 44px (lg), 32px (sm). Variantes
  `default`, `accent`, `outline`, `secondary`, `ghost`, `destructive`, `link`.
  Foco com anel de 3px e `--ring`.
- **Inputs, selects e textareas:** 40px, contorno `--input` com 3.23:1,
  fundo `--surface`, foco com anel e `aria-invalid` em perigo.
- **Cartões:** contorno de 1px, fundo `--surface`, raio 8px, sombra mínima.
- **Badges de estado:** 12px, uppercase, raio 4px. `success` para ativo,
  `warning` para em pausa, `outline` para arquivado, `neutral` para rascunho.
- **Vazio:** `EmptyState` com contorno tracejado, ícone Lucide e ação opcional.
- **Loading:** `Skeleton` com a forma do conteúdo final, nunca spinner genérico.
- **Erro:** `Alert role="alert"` com mensagem e ação de repetir.

Estados obrigatórios em cada controlo: default, hover, focus-visible, disabled,
loading e error. O movimento é limitado a transições de cor e 1px no `active`;
`prefers-reduced-motion` é respeitado globalmente.

---

## 6. Regras

1. Usar tokens semânticos; não escrever hex em componentes.
2. O acento é preenchimento ou marcador. Para texto verde usar `--success`.
3. Não introduzir dark mode nesta fase; `.dark` não está definido.
4. Não usar gradientes, brilhos exteriores ou sombras pretas.
5. Estados assíncronos têm sempre loading, vazio e erro.
6. Ícones vêm de `lucide-react`; não desenhar ícones à mão.
7. O foco do teclado é sempre visível, incluindo o skip link.
8. O conteúdo principal usa landmarks (`header`, `main`, `footer`, `nav`) e
   labels acessíveis.

---

## 7. Ficheiros principais

| Ficheiro | Papel |
|---|---|
| `src/app/globals.css` | tokens, tipografia, base, utilitários |
| `src/app/[locale]/layout.tsx` | carregamento das fontes e `lang` |
| `src/components/ui/*` | botões, inputs, cards, badge, select, alert, skeleton |
| `src/components/shared/*` | header público, footer, marca, navegação da app |
| `src/app/[locale]/(public)/page.tsx` | landing |
| `src/app/[locale]/(public)/offers/page.tsx` | listagem de ofertas |
| `src/features/listings/components/public-listings.tsx` | filtro, lista e estados |
| `scripts/contrast-check.mjs` | verificação AA dos tokens |

Fotografia da landing: *CNC machining centre*, Elma Verhouden, Wikimedia
Commons, domínio público.
