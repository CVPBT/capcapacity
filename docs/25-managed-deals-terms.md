# 25 — Termos dos negócios geridos (página legal)

> **Estado:** página implementada na working tree de `feat/managed-deals`.
> **Versão dos termos:** `2026-12-07` (`MANAGED_DEALS_TERMS_VERSION`).
> **Natureza:** rascunho de produto e contrato para revisão jurídica. Não é
> aconselhamento jurídico nem a versão vinculativa final.

---

## 1. Objetivo

Substituir o checkbox isolado dos diálogos de introdução/negócio por uma
página de termos detalhada, legível e imprimível, que explique o modelo de
negócios geridos da Fase 1: introdução, aceitação mútua, comissão, escrow
manual, não-circunvenção, reviews, disputas, dados e limitações.

A página é da **app privada** e não altera os textos legais do site público.

## 2. Rota e acesso

- Rota: `/[locale]/legal/managed-deals`
- Ficheiro: `src/app/[locale]/(app)/legal/managed-deals/page.tsx`
- Shell autenticado: o layout `(app)` exige sessão.
- `noIndex` via `noIndexMetadata` (e o layout `(app)` também define
  `robots.index = false`).
- Conteúdo em PT e EN, sempre por `next-intl`.

### Blocker de integração no proxy

`src/proxy.ts` redireciona atualmente **todos** os caminhos `/legal/*` para o
site público (`src/proxy.ts:48-59`), incluindo esta rota. Enquanto o redirect
não for excecionado, a página responde `308` para `NEXT_PUBLIC_SITE_URL`.

Alteração necessária, fora do ownership desta frente:

```ts
const isManagedDealsTerms =
  segment === "/legal/managed-deals" ||
  segment.startsWith("/legal/managed-deals/");

if (
  !isManagedDealsTerms &&
  (segment === "/help" || segment.startsWith("/legal/"))
) {
  // redirect para o site público
}
```

Recomenda-se também adicionar `"legal/managed-deals"` a `PROTECTED_SEGMENTS`
para o gate otimista do proxy. O layout `(app)` continua a ser a autorização
real.

## 3. Estrutura da página

- Cabeçalho com `PageHeader`, badge de rascunho, versão, data e botão de
  impressão.
- Aviso de rascunho sujeito a revisão jurídica.
- Índice lateral sticky no desktop, com estado ativo por scroll.
- Índice móvel em `<details>`.
- Secções em cartões brancos, com âncoras estáveis e link de âncora.
- Estilos de impressão (`print:`) para esconder navegação e simplificar os
  cartões.

Âncoras, por ordem:

| # | Âncora | Conteúdo |
|---|---|---|
| 1 | `#role` | O que é a CapCapacity; facilitadora, não parte, não garante |
| 2 | `#definitions` | Introdução, negócio, milestone, revelação de contactos, comissão, escrow, não-circunvenção, review |
| 3 | `#introductions` | Pedido, análise, aceitação, revelação, negócio |
| 4 | `#responsibilities` | O que as empresas definem vs. o que a plataforma define |
| 5 | `#commission` | 5% por omissão, mínimo 250 €, máximo 5.000 €, base efetivamente paga, fatura no último milestone |
| 6 | `#payments` | Escrow manual, financiar, marcar recebido, submeter, aceitar, libertar, faturar; sem PSP automático |
| 7 | `#non-circumvention` | 12 meses, oportunidade definida, reporte, auditoria, consequências |
| 8 | `#reviews` | Só após `COMPLETED`, bilateral, uma por organização |
| 9 | `#disputes` | Disputas e reembolsos manuais na Fase 1 |
| 10 | `#data` | Contactos só após aceitação mútua, auditoria, retenção |
| 11 | `#limitations` | Sem garantia de qualidade/pagamento; responsabilidade das empresas; revisão pendente |
| 12 | `#contact` | Apoio e privacidade |

## 4. i18n

Namespace novo: **`ManagedDealsTerms`**.

Chaves principais:

- `meta.title`, `meta.description`
- `page.eyebrow`, `page.title`, `page.description`
- `page.updatedLabel`, `page.updatedDate`, `page.versionLabel`
- `page.draftBadge`, `page.print`, `page.fullTermsLink`
- `page.tocTitle`, `page.tocAriaLabel`, `page.anchorLabel`
- `draft.title`, `draft.body`
- `sections.role.{title,paragraphs,callout}`
- `sections.definitions.{title,intro,items}`
- `sections.introductions.{title,intro,steps,note}`
- `sections.responsibilities.{title,intro,companiesTitle,companies,platformTitle,platform,note}`
- `sections.commission.{title,paragraphs,parameters,calculationTitle,calculation,exampleTitle,example,note}`
- `sections.payments.{title,intro,steps,note}`
- `sections.nonCircumvention.{title,paragraphs,items,note}`
- `sections.reviews.{title,paragraphs,items,note}`
- `sections.disputes.{title,paragraphs,items,note}`
- `sections.data.{title,paragraphs,items,note}`
- `sections.limitations.{title,paragraphs,items}`
- `sections.contact.{title,body,supportLabel,supportEmail,privacyLabel,privacyEmail}`
- `footer.versionNote`, `footer.draftNote`, `footer.backToTop`

Para um link a partir dos diálogos:

```tsx
const t = useTranslations("ManagedDealsTerms.page");
<Link href="/legal/managed-deals" target="_blank" rel="noreferrer">
  {t("fullTermsLink")}
</Link>
```

`Link` de `@/i18n/navigation` acrescenta o prefixo de locale. A rota é interna
da app; não usar o URL do site público.

## 5. Notas para a frente de produto/servidor

O texto descreve a regra pretendida; estes pontos do servidor devem ser
alinhados antes de o apresentar como vinculativo:

1. **Comissão sobre o valor pago.** `calculateCommission`/`deal.create`
   calculam o snapshot sobre o valor total do negócio. A página diz “montante
   efetivamente pago” e fatura no último milestone. Confirmar recálculo no
   fecho/reembolsos.
2. **Reviews em `COMPLETED`.** A página diz “só depois de `COMPLETED`”; o
   servidor ainda permite `ACCEPTED` em `canReviewDeal`. Alinhar.
3. **Aceitação bilateral do negócio.** A página diz que ambas as empresas
   aceitam os termos do negócio antes de pagamentos. Manter o gate no servidor.
4. **Feature flag.** A página não está condicionada por
   `MANAGED_DEALS_ENABLED`; o link nos diálogos deve continuar a aparecer
   apenas quando o fluxo gerido estiver ativo.
5. **Emails.** `apoio@capcapacity.tech` e `privacidade@capcapacity.tech` vêm da
   copy pública existente; confirmar as caixas reais antes de produção.
6. **Jurista.** O aviso de rascunho e a revisão jurídica continuam pendentes.

## 6. Ficheiros

- `src/app/[locale]/(app)/legal/managed-deals/page.tsx`
- `src/features/deals/terms/sections.ts`
- `src/features/deals/terms/managed-deals-terms-page.tsx`
- `src/features/deals/terms/terms-table-of-contents.tsx`
- `src/features/deals/terms/print-terms-button.tsx`
- `messages/pt.json` e `messages/en.json` (apenas o namespace
  `ManagedDealsTerms`)
