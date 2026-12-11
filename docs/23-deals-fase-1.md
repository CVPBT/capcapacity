# 23 — Deals geridos: Fase 1 (concierge)

> **Estado:** implementação integrada na linha principal; ver [27 — Revisão de UX: Negócios](./27-revisao-ux-deals.md) para o acompanhamento.
> **Âmbito:** introdução registada, deal room simples, pagamento manual e comissão.
> **Não inclui:** escrow automático, PSP integrado, chat, ranking complexo, financiamento.

---

## 1. Objetivo da Fase 1

Permitir que duas empresas:

1. peçam/aceitem uma introdução;
2. aceitem os termos da plataforma (comissão + não-circunvenção);
3. vejam os contactos só depois da aceitação;
4. registem um negócio com valor, prazo, critério de aceitação e documentos;
5. acompanhem um pagamento manual;
6. deixem feedback bilateral.

A plataforma define o **processo**; as empresas definem o **conteúdo** do negócio.

---

## 2. Modelo de dados (Prisma)

### `Introduction`

| Campo | Tipo | Nota |
|---|---|---|
| `id` | String cuid | PK |
| `offerId` / `needId` | String? | Uma das duas |
| `fromOrganizationId` | String | Quem pede |
| `toOrganizationId` | String | Quem recebe |
| `requestedByUserId` | String | Auditoria |
| `message` | String? | Pedido curto |
| `status` | enum | requested/accepted/declined/expired |
| `fromTermsAcceptedAt` | DateTime? | Aceitação dos termos |
| `toTermsAcceptedAt` | DateTime? | Aceitação dos termos |
| `contactRevealedAt` | DateTime? | Só após ambas |
| `expiresAt` | DateTime | Expiração |
| `createdAt` / `updatedAt` | DateTime | — |

### `Deal`

| Campo | Tipo | Nota |
|---|---|---|
| `id` | String cuid | PK |
| `introductionId` | String unique | 1:1 |
| `buyerOrganizationId` | String | — |
| `supplierOrganizationId` | String | — |
| `title` | String | — |
| `scope` | String? | Texto livre |
| `currency` | String | Default EUR |
| `amount` | Decimal | Valor total |
| `commissionRate` | Decimal | Snapshot |
| `commissionAmount` | Decimal | Calculado |
| `status` | enum | draft/terms_accepted/in_progress/delivered/accepted/completed/cancelled/disputed |
| `createdAt` / `updatedAt` | DateTime | — |

### `Milestone`

| Campo | Tipo | Nota |
|---|---|---|
| `id` | String cuid | PK |
| `dealId` | String | — |
| `title` | String | — |
| `amount` | Decimal | — |
| `dueDate` | DateTime? | — |
| `acceptanceCriteria` | String? | — |
| `status` | enum | pending/funded/submitted/accepted/released/disputed |
| `sortOrder` | Int | — |

### `DealEvent`

Auditoria imutável: `dealId`, `type`, `actorUserId?`, `actorOrganizationId?`, `payload Json?`, `createdAt`.

### `Review`

`dealId`, `authorOrganizationId`, `subjectOrganizationId`, `role` (buyer/supplier), `rating` (1–5), `comment`, `publishedAt`, `reply?`.

### `CommissionInvoice`

`dealId`, `number`, `amount`, `currency`, `status` (pending/invoiced/paid/void), `issuedAt`, `paidAt`.

---

## 3. API tRPC (Phase 1)

| Procedure | Input | Output |
|---|---|---|
| `intro.request` | listing kind/id, message | Introduction |
| `intro.list` | inbox/outbox | Introduction[] |
| `intro.accept` | id | Introduction |
| `intro.decline` | id | Introduction |
| `intro.get` | id | Introduction + contact? |
| `deal.create` | introId, title, scope, amount, currency | Deal |
| `deal.get` | id | Deal + milestones + events |
| `deal.list` | role (buyer/supplier) | Deal[] |
| `deal.updateMilestone` | dealId, milestoneId, status/action | Milestone |
| `deal.markPayment` | dealId, milestoneId, action (received/released) | Deal |
| `review.create` | dealId, rating, comment | Review |
| `admin.deals.list` | filters | Deal[] |
| `admin.deals.markPayment` | dealId, milestoneId, action | Deal |

Regras:

- Só as duas organizações do deal (e admin) acedem.
- `intro.accept` só revela contacto quando **ambas** aceitaram.
- Nenhuma listagem/match devolve contactos; o contacto só é revelado por `intro.get`/`deal.get` depois de ambas as aceitações.
- Transições de estado validadas no servidor.
- Todas as mutações relevantes criam `DealEvent`.

---

## 4. Fluxo sempre ativo

O fluxo de introduções/deals geridos e o gate de contactos estão sempre ativos: já não existe feature flag. Os contactos nunca são devolvidos diretamente pelo matching nem por listagens; ficam ocultos até à aceitação mútua da introdução e só são expostos por `intro.get`/`deal.get`.

### 4.1 Introduções sem publicação do requerente

- `offerId` ou `needId` identifica a **listagem alvo**; `requesterListingId` é opcional.
- Sem listagem do requerente, a introdução guarda apenas a listagem alvo e continua válida: contrato ativo + mensagem + rate limit.
- Aparece em `/company/deals` como qualquer introdução (listagem alvo, contraparte, estado e contacto após aceitação).
- Não aparece em `/matches` enquanto não existir um par de listagens do requerente.
- Deals, comissões, reporte e feedback dependem da introdução e das organizações, não dos IDs das listagens.

---

## 5. UI (Fase 1)

### Rotas

- `/[locale]/introductions` — inbox/outbox.
- `/[locale]/deals/[id]` — deal room.
- `/[locale]/admin/deals` — admin de deals/pagamentos.

### Componentes

- `IntroRequestDialog` — pedido + resumo dos termos.
- `IntroList` / `IntroCard` — aceitar/recusar.
- `DealRoom` — cabeçalho, termos, milestone, documentos, pagamento, timeline.
- `DealStatusBadge`, `MilestoneList`, `CommissionSummary`, `DealTimeline`.
- `AdminDealTable` / `AdminDealDetail` — marcar pago/libertado, gerar comissão.

Usar os componentes existentes (`Card`, `Button`, `Badge`, `Input`, `Textarea`, `PageHeader`) e o estilo de cartões brancos já aplicado no Market. Sem chat; no máximo notas.

---

## 6. Ownership de ficheiros (agentes)

| Frente | Ficheiros |
|---|---|
| **Domínio/API** | `prisma/schema.prisma`, `prisma/migrations/**`, `src/server/modules/deals/**`, `src/server/api/routers/{intro,deal,review}.ts`, `src/server/api/root.ts`, `src/server/modules/matching/**` (gating), testes server |
| **UI deals** | `src/features/deals/**`, `src/app/[locale]/(app)/deals/**`, `src/app/[locale]/(app)/introductions/**` |
| **Admin deals** | `src/features/admin/deals/**`, `src/app/[locale]/(app)/admin/deals/**` |
| **Audit** | relatório em `docs/` (sem alterar código) |

Regras:

- Não editar ficheiros fora do ownership.
- Não alterar mensagens/i18n partilhadas sem reportar.
- Não commitar; deixar alterações na working tree e reportar ficheiros.
- Correr `node_modules/.bin/biome check` apenas nos ficheiros próprios.
- Não arrancar outro dev server.

---

## 7. Critérios de aceitação

- [ ] Duas empresas pedem/aceitam introdução.
- [ ] Contactos só aparecem após ambas as aceitações.
- [ ] Deal criado com valor, milestone e critério.
- [ ] Admin marca pagamento recebido/libertado.
- [ ] Comissão calculada e registada.
- [ ] Review bilateral após conclusão.
- [ ] Auditoria de contactos/aceitações/pagamentos.
- [ ] Testes de autorização e de fuga de contactos.
- [ ] `tsc` e Biome passam nos ficheiros alterados.
- [ ] Fluxo gerido e gate de contactos sempre ativos.

---

## 8. Fora de âmbito

- PSP/escrow automático.
- Upload de ficheiros (guardar URLs/notas nesta fase).
- Chat em tempo real.
- Ranking complexo.
- Verificação automática de empresas.
- Financiamento/seguro.
- Comissão sobre negócios não geridos.

---

## 9. Blockers de integração (auditoria 24)

Antes de ligar a UI mock ao servidor:

1. **Contacto fora do contrato de UI**: remover `contact` de `IntroRequestTarget` e tornar `Introduction.contact` opcional; nunca guardar contacto em estado de pedido pendente.
2. **`intro.request`**: exigir match válido e `acceptTerms`/`termsVersion` explícitos; limitar spam por organização/par.
3. **`intro.message`**: não mostrar ao destinatário antes da aceitação; redigir/detectar contactos.
4. **Gate de contactos fail-closed**: o gate é independente de qualquer flag; introduções pendentes/recusadas nunca reabrem contactos.
5. **Review**: apenas em `COMPLETED`, uma por lado; `publishedAt` explícito.
6. **Retenção**: remover cascatas de organização/listagem sobre deals/eventos/faturas; usar `Restrict`/`SetNull` e snapshots.
7. **Cache**: `queryClient.clear()` no sign-out/mudança de organização; `Cache-Control: no-store` em dados autenticados.
8. **Aceitação bilateral do deal**: `deal.create` não pode saltar para `TERMS_ACCEPTED` sem a contraparte aceitar valor/âmbito/milestones.

P1: `admin.deals.*`, unique de introdução ativa, validação de website/descrição contra contactos, `DealEvent.payload` fechado, alinhamento de copy/termos/FAQ.

Ver [24 — Auditoria de deals e contactos](./24-deals-audit.md).
