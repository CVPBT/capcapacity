# 22 — Modelo de negócio: comissão sobre negócios geridos

> **Estado:** proposta em discussão (2026-12-07). Ainda não implementado.
> **Âmbito:** modelo comercial, controlo de contactos, escrow, comissão e não-circunvenção.
> **Não é aconselhamento jurídico.** As partes de pagamentos, escrow, fiscalidade e cláusulas contratuais têm de ser validadas por um jurista e por um prestador de pagamentos licenciado.

---

## 1. Decisão-base

O modelo de negócio é **comissão**. Para a comissão ser cobrável, a plataforma tem de controlar pelo menos um destes três pontos:

1. **o pagamento**;
2. **o contrato**;
3. **a introdução/contacto**.

A escolha deste documento é controlar **os três**, com ênfase no pagamento:

- a introdução é registada na plataforma;
- o negócio é documentado numa *deal room*;
- o pagamento passa por um **parceiro de escrow** licenciado;
- a comissão é cobrada sobre o valor efetivamente pago.

A plataforma é **facilitadora**, não é parte no contrato entre as empresas e **não garante** a prestação. O produto deve falar de **proteção**, **acompanhamento** e **verificação** — nunca de “garantia”.

---

## 2. Porque o contacto direto sozinho não chega

O produto atual devolve os contactos diretamente nas correspondências. Isso é incompatível com um modelo de comissão, porque:

- não existe um evento cobrável;
- o negócio fecha por telefone/email e a plataforma nunca sabe o valor;
- não há forma fiável de provar o incumprimento;
- as empresas têm incentivo para sair da plataforma.

**Conclusão:** se a comissão é o modelo, o contacto tem de ser desbloqueado **dentro de um negócio registado**, não apenas por existir um match.

---

## 3. Fluxo do negócio gerido

1. **Descoberta / match** — a empresa encontra uma oferta ou necessidade.
2. **Pedido de introdução** — um clique, com uma mensagem curta. Os contactos continuam ocultos.
3. **Aceitação dos termos** — as duas empresas aceitam a comissão e a cláusula de não-circunvenção. É o momento contratual.
4. **Deal room** — contactos revelados, mensagens, documentos, proposta e milestones.
5. **Contrato/PO** — a plataforma regista o âmbito e o valor acordado.
6. **Pagamento para escrow** — o comprador paga para o parceiro licenciado.
7. **Libertação por milestones/aceitação** — o fornecedor recebe; a comissão é retida/faturada.
8. **Feedback bilateral** — reviews verificadas por transação; reputação e ranking.

> O ponto crítico é o **passo 6**. Sem pagamento controlado, a comissão depende de boa-fé e de litígio.

---

## 4. O que a plataforma controla

| Elemento | Como é controlado | Porque importa |
|---|---|---|
| **Introdução** | Pedido/aceitação registados; contactos só depois | Cria o evento e a obrigação |
| **Contrato** | Deal room com proposta, PO, milestones | Dá base documental à comissão |
| **Pagamento** | Escrow via parceiro licenciado | Único controlo fiável da comissão |
| **Reputação** | Reviews só após transação verificada | Valor para ficar dentro |
| **Disputas** | Processo com evidências e prazos | Reduz risco percebido |

---

## 5. Comissão

### 5.1 Base de incidência

- **Sobre o valor efetivamente pago**, não sobre o valor estimado da listagem.
- Por milestone ou no total, conforme o fluxo.
- Se houver reembolso, a comissão é recalculada.
- A comissão é cobrada **no momento do payout**, deduzida ao fornecedor ou faturada ao comprador (decisão em aberto).

### 5.2 Estrutura proposta (a validar no piloto)

| Parâmetro | Proposta inicial | Nota |
|---|---|---|
| Taxa | **3–8%** | Começar em 5% no piloto |
| Mínimo | €250 | Evita comissões irrelevantes |
| Máximo | €5.000 | Torna o modelo previsível |
| Duração | Primeiro negócio + 12 meses | Evita fuga imediata |
| Quem paga | Fornecedor (deduzido) ou comprador | Testar as duas no piloto |
| Faturação | Automática, com IVA | Integrar com contabilidade |

### 5.3 O que a comissão compra

A comissão não é um imposto. Deve ser apresentada como o preço de:

- pagamento protegido;
- processo de disputa;
- documentação e faturação;
- reputação verificada;
- prioridade e acesso.

---

## 6. Incentivos para ficar dentro

O objetivo não é prender. É fazer com que **fechar dentro seja melhor do que fechar fora**.

### 6.1 Dentro da plataforma

- **Proteção de pagamento:** o comprador paga para escrow; o fornecedor sabe que o dinheiro existe; o comprador só liberta quando aceita.
- **Disputas:** processo com evidências, prazos e mediação.
- **Faturação:** faturas, recibos, histórico e documentação num só sítio.
- **Reputação:** reviews verificadas por transação; score e badge.
- **Prioridade:** mais visibilidade e melhores matches para quem fecha dentro.
- **Financiamento/seguro:** mais tarde, apenas para negócios geridos na plataforma.

### 6.2 Fora da plataforma

- Sem proteção de pagamento.
- Sem processo de disputa.
- Sem reputação verificada.
- Sem prioridade/visibilidade.
- Comissão continua devida dentro da janela de não-circunvenção.
- Risco de suspensão da conta em caso de incumprimento.

### 6.3 Princípio de design

> A plataforma deve ser o caminho **mais fácil, mais seguro e mais previsível**. Se for mais caro e mais lento do que fechar fora, a comissão não se sustenta.

---

## 7. Cláusula de não-circunvenção

### 7.1 O que diz

> “Se a CapCapacity apresentar uma empresa a outra, e essas empresas transacionarem entre si nos 12 meses seguintes, a comissão é devida — mesmo que o negócio seja fechado fora da plataforma.”

### 7.2 O que tem de estar definido

| Elemento | Definição |
|---|---|
| **Oportunidade** | Listagem + empresa + data da introdução |
| **Duração** | 12 meses após a introdução |
| **Comissão** | Percentagem, mínimo/máximo, base de cálculo |
| **Reporte** | Obrigação de comunicar o negócio e pagar |
| **Auditoria** | Direito a pedir PO, fatura ou comprovativo |
| **Consequências** | Comissão em falta, juros, suspensão, perda de prioridade |

### 7.3 Limitações

- Provar um negócio fechado fora é difícil.
- Penalizações exageradas podem não ser válidas.
- Monitorizar comunicações privadas tem limites legais (GDPR).
- Em B2B, alguma leakage é inevitável.

**A cláusula é a rede de segurança, não o motor.** O motor é o controlo do pagamento.

### 7.4 Como aplicar sem ser hostil

- Pedir aceitação dos termos **no momento da introdução**, com linguagem simples.
- Criar um fluxo fácil de “reportar negócio” e faturar automaticamente.
- Dar desconto/benefício a quem reporta voluntariamente.
- Reservar auditoria e penalização para casos claros.
- Não aceder a comunicações privadas fora da plataforma.

---

## 8. MVP e fases

### Fase 1 — Piloto manual (agora)

- Deal room simples (página partilhada + documentos).
- Pedido de introdução + aceitação de termos.
- Escrow **manual** através de parceiro licenciado.
- Comissão faturada manualmente.
- Feedback bilateral após a transação.
- Limitar a 10–20 negócios para validar operação e aceitação.

### Fase 2 — Automação

- Escrow/payouts automáticos.
- Milestones e aceitação no produto.
- Faturação e impostos integrados.
- Reviews e ranking automáticos.
- Painel de comissões e disputas.

### Fase 3 — Produto financeiro

- Financiamento de faturas.
- Seguro/performance bond via parceiro.
- API para grandes compradores.
- Integrações logísticas.

---

## 9. Requisitos operacionais e legais

- **Parceiro de pagamentos/escrow licenciado** (Stripe Connect, Mangopay ou equivalente). Não construir escrow próprio sem validação jurídica.
- **KYC/AML** das empresas, conforme o parceiro e a jurisdição.
- **Termos e condições** com comissão, não-circunvenção, limites de responsabilidade e processo de disputa.
- **GDPR** para contactos, reviews e dados de negócio.
- **Fiscalidade** de comissões, IVA e documentação.
- **Ranking/reviews** com critérios objetivos, direito de resposta e moderação.
- **Mediação de disputas** com SLA e regras claras.
- **Seguro/garantia** apenas com parceiro; nunca prometer garantia própria.

---

## 10. Métricas do modelo

| Métrica | O que mede |
|---|---|
| Pedidos de introdução | Procura qualificada |
| Taxa de aceitação | Qualidade da introdução |
| Negócios registados | Aderência ao fluxo |
| Pagamentos via escrow | Captura real |
| Leakage estimada | Negócios que fogem |
| Take rate efetiva | Comissão / GMV |
| Tempo até fecho | Eficiência |
| Disputas | Risco operacional |
| Repetição | Valor da reputação |
| NPS das duas partes | Satisfação |

---

## 11. O que não fazer

- Comissão sem controlar pagamento ou contrato.
- Prometer “garantia” de cumprimento.
- Reviews abertas sem transação verificada.
- Escrow próprio sem parceiro licenciado.
- Penalizações desproporcionadas.
- Monitorizar emails/telefones privados.
- Esconder a comissão até ao momento do pagamento.

---

## 12. Questões em aberto

1. Quem paga a comissão: comprador, fornecedor ou ambos?
2. Taxa inicial: 3%, 5% ou 8%? Com mínimo/máximo?
3. A comissão aplica-se ao primeiro negócio ou a todos os repeats?
4. Duração da não-circunvenção: 6, 12 ou 24 meses?
5. Que parceiro de escrow usar em Portugal/UE?
6. Como tratar reembolsos, cancelamentos e disputas?
7. Que critérios entram no ranking e com que peso?
8. Qual o SLA de mediação?
9. O piloto é concierge ou já automatizado?
10. Que dados de negócio podem ser exportados/faturados?

---

## 13. Resumo para não esquecer

> **Comissão exige controlar o pagamento.** A introdução cria a obrigação, o contrato dá-lhe base, o escrow cobra-a. Os incentivos fazem as empresas querer ficar; a não-circunvenção é a rede de segurança. Sem escrow, a comissão é uma intenção.

---

## 14. Relacionados

- [05 — Funcionalidades](./05-funcionalidades.md) — BILL/monetização.
- [08 — Matching](./08-matching.md) — acesso e contactos.
- [10 — Segurança](./10-seguranca.md) — exposição de contactos.
- [12 — Decisões abertas](./12-decisoes-abertas.md) — D11 (pagamentos) e D12 (modelo comercial).
- [14 — Design system](./14-design-system.md) — linguagem de “proteção”, não “garantia”.
- [20 — Redesign visual](./20-redesign-visual.md) — tom e hierarquia visual.
