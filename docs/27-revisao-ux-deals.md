# 27 — Revisão de produto e UX: Negócios (`/company/deals`)

> **Estado:** revisão sobre a working tree de 2026-12-09. Não altera código,
> schema, rotas nem mensagens.
> **Âmbito:** página `/company/deals`, cartão de introdução, aceitação/recusa,
> contacto, comunicação de negócio fechado, confirmação e feedback.
> **Método:** inspeção da UI, DTOs, serviços, rotas e copy. Não inclui testes
> com utilizadores nem auditoria visual pixel-a-pixel.
> **Contexto importante:** o código ainda contém o modelo e a copy de um deal
> room completo (`Deal`, `Milestone`, `Review`, `Deals.deal`,
> `Deals.createDeal`), mas a experiência viva é introdução + contacto +
> `DealReport` + `OpportunityFeedback`. Esta revisão parte do que está vivo.

---

## 0. Sumário executivo

**O diagnóstico numa frase:** a página chama-se Negócios, mas hoje é uma
caixa de entrada de pedidos de contacto; depois de aceitar, o utilizador fica
sem um sítio claro para conduzir a oportunidade e fechar o ciclo.

**O que já está bem**

- O modelo de confiança — identidade cega, contratos ativos e contacto só
  depois da aceitação — é um diferenciador real e está bem defendido no
  servidor.
- A inbox/outbox com contagens e o cartão de aceitação são compreensíveis.
- O back office de comissões tem pesquisa, filtros, confirmação, disputa e
  faturação.
- O servidor valida papéis, contratos e transições; a UI não é a única
  barreira.

**Os cinco problemas que mais pesam**

1. **O destinatário decidia sem contexto.** Via a própria listagem como
   título, uma empresa cega e uma mensagem oculta. Não sabia o que o
   requerente oferece/procura nem porquê. **Resolvido parcialmente:** o cartão
   passa a abrir o ecrã de matching; a mensagem continua oculta até à
   aceitação.
2. **O cartão é uma página de detalhe dentro de uma lista.** Mostra termos,
   contratos, perfil cego, contacto, report e feedback ao mesmo tempo. A ação
   principal — aceitar/recusar — fica no fim.
3. **O meio do funil não existe.** Aceite = contacto revelado; o passo
   seguinte é “comunicar negócio fechado”. Não há “em negociação”, “próximo
   passo”, “ganho” ou “perdido”.
4. **O fecho era unilateral e invisível.** Quem reporta não via o estado; a
   contraparte não confirmava nem contestava na UI; o CTA de report reaparecia
   e devolvia erro de duplicado. **Resolvido nesta iteração** para o report;
   notificações e o fluxo “perdido” continuam em aberto.
5. **O feedback era pedido cedo demais e era pesado demais.** Eram seis
   inputs (geral, comunicação, qualidade, prazos, recomendação e comentário)
   para uma ação que devia ser leve e contextual. **Resolvido parcialmente:**
   o diálogo pede as três dimensões sempre visíveis e o banner espera pelo
   resultado ou 7 dias;
   a semântica contacto vs negócio continua em aberto.

**Recomendação central:** dar ao destinatário o **ecrã de matching** para
analisar o pedido antes de aceitar; separar “lista de triagem” de “detalhe da
oportunidade”; pôr uma fila **Precisa de si** no topo; transformar o fecho num
fluxo composto **“Como terminou?”** com confirmação bilateral e feedback
com as três dimensões obrigatórias; não construir já o deal room completo.

Compor não é juntar os dois formulários num cartão. É sequenciar
**resultado → confirmação → feedback**, cada um no momento e com o responsável
certo.

### Nota de implementação (2026-12-09)

**Decisão de âmbito:** a Fase 1 não gere o intervalo entre o contacto
revelado e o negócio comunicado. O fluxo é **pedido → contacto → fecho**.
Não há “em negociação”, deal room, marcos ou pagamentos geridos nesta fase.
O trabalho seguinte deve reforçar este loop, não fingir um pipeline.

**Implementado nesta iteração**

- O destinatário passou a ter acesso ao **ecrã de matching** a partir do
  cartão. O título da listagem do requerente continua oculto até à aceitação;
  o `matchPath` só é exposto quando o par é pontuável. Se a correspondência
  deixar de existir, o ecrã mostra um estado “indisponível” em vez de 404.
- O remetente vê sempre a própria mensagem e a própria listagem em “Enviados”.
- O cartão foi reorganizado: ação principal no topo, datas relativas, termos
  em disclosure, perfil cego compacto e sem `requestedBy`.
- “Em contacto” e “Fechados” substituem o caixote “Em progresso”; as
  contagens só contam pendentes.
- O report passou a ter estado visível e confirmação/contestação pela
  contraparte; o CTA desaparece depois de reportado.
- Um negócio em contacto pode ser cancelado por qualquer das partes antes do
  report; a introdução vai para “Fechados” e a `activeKey` é limpa para
  permitir um novo pedido mais tarde.
- O report deixou de ser inline: abre num diálogo.
- O feedback pede a classificação geral e as três dimensões (comunicação,
  qualidade, prazos) sempre visíveis e obrigatórias; comentário e recomendação
  continuam opcionais. O banner só aparece após o resultado ou 7 dias.
- O report é EUR-only e a data de fecho tem valor predefinido.

**Ainda em aberto**

- Fila “Precisa de si” e estado “tudo em dia”.
- Cancelar pedido enviado.
- Notificações/digest para pedidos e reports.
- Política de comissão dinâmica na UI.
- Testes end-to-end do fecho e da confirmação pela contraparte.

---

## 1. O que existe hoje

### 1.1 Fluxo atual

```text
Mercado / Match
  └─ Pedir introdução (mensagem + confirmar termos)
       └─ /company/deals
            ├─ Recebidos: aceitar / recusar
            ├─ Enviados: aguardar (cancelar continua em aberto)
            ├─ Em contacto: contactos revelados
            │    ├─ Comunicar negócio fechado
            │    └─ Avaliar contacto
            └─ Fechados: report / recusado / expirado
                 └─ Contraparte confirma/contesta; admin fatura
```

O fluxo termina no admin. Do lado das empresas, depois do report não há
estado, confirmação, recibo nem acompanhamento.

### 1.2 Dois modelos a conviver no código

- **Vivo:** `Introduction`, `OpportunityFeedback`, `DealReport`.
- **Latente:** `Deal`, `Milestone`, `Review`, `CommissionInvoice`,
  `Deals.deal`, `Deals.createDeal`.
- O `appRouter` não tem router `deal`; não existe página `/deals/[id]` nem
  “deal room” acessível. Há copy e tipos para um produto que ainda não está
  ligado.

Isto explica em parte a sensação de “falta algo”: a UI promete, na copy e nos
tipos, um negócio gerido; a experiência entrega uma introdução com dois
formulários.

Além disso, “Em progresso” era um caixote: contava todas as introduções
aceites, incluindo as que já tinham sido reportadas ou avaliadas. Não havia
“Fechados” nem arquivo, por isso a pasta nunca esvaziava e perdia-se a noção
do que ainda estava ativo.

As contagens de “Recebidos” e “Enviados” também incluíam recusados e expirados
(`introductions-view.tsx:48-57`). O número ao lado da pasta não representava
trabalho pendente; misturava “precisa de resposta” com histórico. **Resolvido
nesta iteração** com as tabs “Recebidos / Enviados / Em contacto / Fechados”.

### 1.3 Anatomia do cartão antes desta iteração

| Bloco | O que mostra | Observação |
|---|---|---|
| Cabeçalho | Tipo de listagem, estado, “Pedido de/para X” | Duplica o painel da contraparte |
| Título | Título da listagem alvo | Num pedido recebido, é a listagem da própria empresa |
| Mensagem | Texto ou caixa “mensagem oculta” | Oculto até à aceitação, para ambos os lados |
| Datas | Pedido a, expira a, expirado a | Datas absolutas, sem contagem decrescente |
| Termos | Contrato das duas organizações + link | Informação organizacional repetida em cada cartão |
| Contraparte | Avatar, nome/cidade/região | Nome só depois de aceite |
| Perfil cego | País e certificações | Único contexto antes da aceitação |
| Contacto | Cartão verde com email/telefone | Só depois de aceite + contratos |
| Fecho | Report + feedback | Os dois CTAs aparecem juntos, sempre |
| Ações | Aceitar/recusar | No fundo do cartão, no mobile depois de tudo |

Referências: `src/features/deals/components/intro-card.tsx:123-335`,
`src/features/deals/components/introductions-view.tsx:136-235`.

Visualmente, o cartão tem muitos blocos com o mesmo peso: badges, título,
citação, datas, termos, painel lateral, caixas tracejadas, cartão verde e
botões. A ação principal é o elemento mais pequeno e está no fundo. A
hierarquia devia ser **estado → contexto → ação**, com o resto em detalhe.

---

## 2. O trabalho do utilizador

| Momento | Pergunta do utilizador | O que precisa | O que a UI dá | Gap |
|---|---|---|---|---|
| Recebi um pedido | “Isto é para mim? Quem é? O que quer? Vale a pena?” | Contexto do requerente, mensagem, prazo, ação | A própria listagem, empresa cega, mensagem oculta | **Crítico** |
| Enviei um pedido | “Viram? Posso cancelar? O que escrevi?” | Estado, tempo restante, mensagem enviada, cancelar | “A aguardar”, sem cancelar, mensagem oculta | **Alto** |
| Aceitei | “E agora? Qual é o próximo passo?” | Contacto, contexto, próximo passo | Contacto + dois formulários | **Crítico** |
| Fechei | “Como reporto? Quem confirma? Quanto é a comissão?” | Resultado, valor, confirmação, estado, arquivo | Formulário, sem estado, confirmação nem arquivo | **Crítico** |
| Quero avaliar | “Vale a pena? É anónimo? Quanto tempo leva?” | Uma pergunta rápida, contexto | Seis inputs, pedidos imediatamente | **Alto** |

A página atual responde bem a “aceitar/recusar”. Falha em “o que acontece
depois”, que é onde está o valor do produto.

---

## 3. Hierarquia de ações

**Regra proposta:** cada estado tem **uma** ação primária. Tudo o resto é
secundário ou vive no detalhe.

| Ação | Hoje | Importância | Recomendação |
|---|---|---|---|
| Iniciar pedido | Só a partir do mercado/match; `newRequest` existe mas não é usado | P1 | CTA “Propor negócio” no topo, com escolha de correspondência |
| Aceitar pedido | Botão no fundo do cartão | P0 | Ação primária no topo do cartão; confirmar consequência |
| Recusar pedido | Botão ao lado de aceitar | P0 | Secundária, com confirmação e motivo opcional |
| Cancelar pedido enviado | Não existe | P1 | Ação secundária em “Enviados” |
| Comunicar negócio fechado | CTA permanente no cartão aceite | P0, mas só no fecho | Passar a “Como terminou?” e desaparecer depois de reportado |
| Confirmar/contestar report | Não existe na empresa | P0 | Fila “Precisa de si” + detalhe |
| Avaliar contacto | CTA ao lado do report | P1 | Secundária, depois do resultado, progressiva |
| Ver termos | Link em cada cartão | P2 | Uma vez por página/detalhe, não por cartão |
| Ver correspondências | Botão no topo | P2 | Manter, mas não competir com a fila |

O cartão atual tem quatro ações concorrentes no mesmo sítio. O utilizador não
sabe qual é “a” ação.

---

## 4. Hierarquia de informação

### 4.1 O teste das quatro perguntas

Um bloco de informação só pertence ao primeiro nível se responder a uma destas
perguntas:

1. **O que é isto?** — listagem, categoria, tipo de pedido.
2. **Quem é?** — empresa cega ou identificada, país, certificações.
3. **O que tenho de fazer?** — aceitar, recusar, cancelar, reportar, confirmar.
4. **O que acontece se eu fizer?** — contacto revelado, comissão, prazo.

Se não responde a nenhuma, é detalhe. Hoje o cartão mostra muita informação que
não passa neste teste — e pouca que passe.

### 4.2 O que mostrar à primeira vista, por estado

| Estado | Primeiro nível | Segundo nível (expandir/detalhe) | Não mostrar |
|---|---|---|---|
| **Recebido pendente** | Estado, prazo relativo, listagem do requerente, pedido redigido, perfil cego, aceitar/recusar | Termos, contratos, perfil completo | Report, feedback, datas absolutas, termos completos |
| **Enviado pendente** | Listagem alvo, mensagem enviada, estado, tempo restante, cancelar | Perfil cego, termos | Aceitar/recusar, report, feedback |
| **Em contacto** | Contraparte, contactos, “em contacto desde”, próximo passo, reportar/avaliar | Timeline, termos, mensagem original, contratos | Perfil cego, expiração, duas linhas de contrato |
| **Fechado** | Valor, data, estado da confirmação, comissão, próximo passo | Notas, histórico, fatura | Aceitar/recusar, contacto outra vez, formulário |
| **Expirado/recusado** | Estado, o que aconteceu, próxima ação (procurar outra) | Histórico | Formulários, prazos, termos |

### 4.3 O que é ruído e pode sair

| Informação | Onde | Porque não paga o aluguer | Ação |
|---|---|---|---|
| `requestedBy` | `intro-card.tsx:178-184` | É sempre `null` no presenter (`presenters.ts:317-318`); o ramo nunca renderiza | Remover do view model ou preencher só no detalhe |
| “Pedido de/para X” | `intro-card.tsx:141-148` | Repete o painel da contraparte | Reduzir a uma linha “De/Para” ou remover |
| Contratos das duas organizações | `intro-card.tsx:203-216` | É informação organizacional, não do pedido; repete-se em todos os cartões | Mover para detalhe ou chip global “Contrato ativo” |
| Link “termos completos” por cartão | `intro-card.tsx:215` | Repetição legal | Um link por página/detalhe |
| Caixas “mensagem oculta” e “contactos protegidos” | `intro-card.tsx:164-169`, `257-260`, `360-372` | Repetem a regra da página (`introductions-view.tsx:179-182`) e a copy dos termos; um pedido pendente chega a mostrar três avisos do mesmo tipo | Substituir por pré-visualização segura ou uma linha |
| Subtítulo da página | `messages/pt.json:937` | A copy existe, mas a página só renderiza o título (`company/deals/page.tsx:94`) | Renderizar um subtítulo curto ou remover a copy |
| Datas absolutas | `intro-card.tsx:171-200` | “Expira a 12/01” obriga a fazer contas | “Expira em 6 dias” no primeiro nível; data exata no detalhe |
| `contactRevealedAt` exato | `intro-card.tsx:421-427` | Baixo valor para a decisão | “Em contacto desde…” no detalhe |
| Campos legados de termos por pedido | `types.ts:178-183` | `fromTermsAcceptedAt`, `toTermsAcceptedAt`, versões e acknowledgement não são mostrados | Remover do view model; manter no servidor para histórico |
| `counterpartBlind` em enviados | `presenters.ts:338-342` | O servidor envia, o presenter descarta para outbox | Mostrar também em enviados ou remover do DTO |
| Copy do deal room | `messages/pt.json:1069-1146` | `Deals.deal`, `Deals.createDeal`, `noDealYet` não têm UI | Remover/ocultar até existir deal room |

### 4.4 Mais detalhe ou menos?

**Menos na lista, mais no detalhe.** O cartão atual tenta ser lista e detalhe
ao mesmo tempo e não faz bem nenhum dos dois.

Regra prática:

- **Lista = triagem.** 3 a 5 dados + 1 ação. Responde “o que precisa de mim?”
  e “o que acontece se eu agir?”.
- **Detalhe = contexto.** Mensagem completa, termos, contratos, histórico,
  estado do report e da comissão. Responde “o que aconteceu e o que preciso de
  saber?”.
- **Não construir já o deal room completo** (marcos, pagamentos, documentos,
  chat). A Fase 1 é concierge; um deal room a meio gera expectativa, suporte e
  manutenção sem operação que o sustente.

O que vale a pena **adicionar** já ao detalhe: listagem do requerente, mensagem
segura, estado do report, confirmação da contraparte e histórico. O que **não**
vale a pena adicionar já: documentos, milestones, escrow, estado de pagamento
detalhado.

---

## 5. O problema central: o pedido não se explica

Este é o ponto com maior impacto na qualidade das aceitações.

### 5.1 O que o destinatário vê

Num pedido recebido:

- O título do cartão é a **listagem alvo** — ou seja, a listagem da própria
  empresa que recebe (`intro-card.tsx:151-156`; o DTO só expõe `offer`/`need`
  alvo, `intro.ts:107-108`).
- A contraparte aparece como “Empresa confidencial”, com país e certificações
  (`intro-card.tsx:72-75`, `253-255`).
- A mensagem está oculta até à aceitação (`intro.ts:350-353`). O cartão mostra
  uma caixa a explicar que está oculta (`intro-card.tsx:164-169`).

Resultado: **o destinatário tem de aceitar para perceber porque é que alguém
lhe está a pedir contacto.** A informação que justifica a aceitação é
exatamente a que está escondida.

A solução não é mostrar a mensagem crua; é desenhar um pedido que não precise
de estar escondido.

### 5.2 O requerente também não via a própria mensagem

**Resolvido nesta iteração.** O servidor passou a devolver a mensagem ao
requerente (`intro.ts`), e o cartão mostra-a em “Enviados”. O destinatário
continua sem a receber antes de aceitar.

### 5.3 O contexto que existia mas não chegava à UI

`introductionSelect` já lê `requesterListingId`; o DTO passou a expor a
listagem do requerente (id, tipo, estado) e um `matchPath` quando o par é
pontuável. O título continua oculto até à aceitação — o destinatário analisa
a proposta no ecrã de matching, que mostra a listagem e os fatores do par sem
revelar a identidade da empresa. Isto preserva a regra da auditoria 24 e dá
ao destinatário o contexto que faltava.

Há uma assimetria clara: o diálogo de pedido mostra `ownListing` ao requerente
(`src/features/deals/components/intro-request-dialog.tsx:165-177`); agora o
destinatário tem o equivalente no ecrã de matching, sem receber a listagem
completa no payload da inbox.

### 5.4 O que foi feito e o que falta

- **Ecrã de matching acessível a partir do cartão**, com `matchPath` calculado
  só quando ambos os lados estão ativos e a categoria é pontuável.
- **Título da listagem do requerente oculto até à aceitação**; o destinatário
  vê o par no ecrã de matching, não no payload da inbox.
- **Mensagem própria sempre visível em “Enviados”**.
- **Resumo estruturado da mensagem** continua em aberto; a mensagem ao
  destinatário continua oculta. Se for mostrada, tem de ser redigida.

Exemplo do primeiro nível implementado:

```text
[Recebido · expira em 6 dias]
Para a sua oferta: Perfis CNC sob medida
Empresa confidencial · Portugal · ISO 9001
[Ver correspondência]  [Aceitar]  [Recusar]
```

O ecrã de matching mostra a listagem do requerente, a descrição e os fatores
do par; a identidade da empresa continua cega.

Isto não é “mostrar mais detalhes”: é mostrar **os detalhes que permitem
decidir**. A segurança continua no servidor; a decisão deixa de ser às cegas.

---

## 6. O ciclo de fecho: report + feedback

### 6.1 O que existe

- `ReportDealForm` é um formulário inline no cartão aceite
  (`report-deal-form.tsx:94-213`).
- O servidor calcula a comissão e cria um `DealReport` único por introdução
  (`commissions/service.ts:222-356`).
- `confirmDeal` e `disputeDeal` existem no serviço e permitem a contraparte
  (ou o admin) confirmar/contestar (`commissions/service.ts:389-522`).
- O admin confirma, contesta, fatura e marca pago
  (`admin-actions.ts:92-170`).
- O feedback é independente e ligado à introdução
  (`feedback-dialog.tsx`, `feedback/service.ts:447-505`).

### 6.2 Problemas do report

**Nesta iteração:** o estado do report passou a aparecer no cartão, a
contraparte confirma/contesta e o CTA desaparece depois de reportado. Os
pontos 1–3 ficam resolvidos; 4–9 continuam em aberto.

1. **Não há estado visível para quem reporta.** `intro.list` não devolve
   `DealReport` (`intro.ts:100-133`), e o sucesso do formulário é local
   (`report-deal-form.tsx:75-92`). Ao recarregar, o CTA “Comunicar negócio
   fechado” volta a aparecer; um segundo submit dá `DEAL_REPORT_EXISTS`.
2. **A contraparte não tem UI para confirmar/contestar.** O serviço suporta,
   mas não há rota, ação de empresa nem cartão. O admin pode confirmar em nome
   da contraparte (`commissions/service.ts:399-403`), o que resolve a operação
   mas não cumpre a promessa bilateral.
3. **O report é oferecido aos dois lados ao mesmo tempo.** O primeiro submit
   ganha; o outro lado recebe erro de duplicado. A UI devia saber quem
   reportou e mostrar o estado, não o formulário.
4. **Moeda sem FX.** O formulário oferece EUR, USD, GBP e CHF
   (`report-deal-form.tsx:152-159`), mas os limites da comissão estão em EUR
   (`commission.ts:9-14`) e não há conversão. A Fase 1 devia ser só EUR, como
   já diz a copy de `createDeal` (`messages/pt.json:1164`), ou converter
   explicitamente.
5. **Base da comissão ambígua.** A copy viva dos termos diz “valor comunicado”
   (`messages/pt.json:1368`), enquanto a copy do deal room e a documentação
   dizem “valor efetivamente pago” (`messages/pt.json:1074`,
   `docs/22-modelo-comissao.md:72`). Sem pagamentos geridos, “efetivamente
   pago” não é verificável. Escolher uma base e alinhar tudo.
6. **Política hardcoded na UI.** O `policyHint` diz 5%, 250 € e 5 000 €
   (`messages/pt.json` `Commissions.report.policyHint`), mas a política pode
   mudar no servidor. Mostrar o cálculo a partir dos termos/versão.
7. **Data de fecho vazia.** O campo `closedAt` não tem default
   (`report-deal-form.tsx:163-172`). Default a hoje; o utilizador corrige se
   precisar.
8. **Não há caminho “perdemos”.** O único resultado é “negócio fechado”. Não
   se captura “não avançámos”, motivo, nem próximo passo. Isso alimenta mal o
   matching e a reputação.
9. **Não há notificação.** Um pedido expira em 30 dias
   (`intro.ts:38`) sem email nem badge. Um report fica `REPORTED` sem
   lembrete para a contraparte.

### 6.3 Problemas do feedback

**Nesta iteração:** o diálogo pede a classificação geral e as três dimensões
sempre visíveis e obrigatórias; o banner só aparece após o resultado ou 7
dias. Continuam em aberto a semântica “contacto vs negócio” e a duplicação
com `Review`.

1. **É pedido cedo demais.** `listPendingFeedback` lista **todas** as
   introduções aceites com contacto revelado e sem feedback
   (`feedback/service.ts:453-462`). O banner “Feedback pendente” aparece
   imediatamente a seguir à aceitação (`introductions-view.tsx:65-70`,
   `197-225`), antes de ter havido negócio.
2. **É pesado demais.** O diálogo pede avaliação geral, comunicação,
   qualidade, prazos, recomendação e comentário
   (`feedback-dialog.tsx:242-343`). Seis inputs para uma ação secundária.
3. **O nome é ambíguo.** “Deixar feedback” tanto pode ser sobre o contacto como
   sobre o negócio; a copy diz “contacto”, o painel de reputação diz
   “avaliações”. O utilizador não sabe o que está a avaliar.
4. **Duplica o futuro `Review`.** Existe `Review` no schema e copy de
   “avaliações do negócio” (`messages/pt.json:1118-1142`), mas a UI usa
   `OpportunityFeedback`. São dois modelos de reputação. Decidir qual é o
   definitivo antes de os dois chegarem ao utilizador.

### 6.4 Fluxos compostos propostos

#### Fluxo A — “Como terminou?” (fecho da oportunidade)

Entrada: botão primário no cartão “Em contacto”. Substitui o CTA permanente
“Comunicar negócio fechado”.

```text
Passo 1 — Resultado
  ( ) Fechámos negócio
  ( ) Não avançámos
  ( ) Ainda em conversa

Passo 2 — Detalhe (só o ramo escolhido)
  Fechámos: valor, moeda (EUR), data, notas; estimativa de comissão;
            “A contraparte vai confirmar este valor.”
  Não avançámos: motivo opcional (preço, prazo, adequação, sem resposta);
                 “Guardar para o histórico.”
  Ainda em conversa: próximo passo + data de acompanhamento; “Lembrar-me.”

Passo 3 — Feedback (opcional, depois do resultado)
  “Como foi o contacto?” 1–5 + comentário opcional.
  [Agora não]
```

Regras:

- O report só é criado no ramo “Fechámos”.
- O ramo “Não avançámos” não cria comissão; cria um registo de resultado
  (idealmente no `Introduction` ou num modelo leve de oportunidade).
- O ramo “Ainda em conversa” não fecha nada; cria um acompanhamento.
- O feedback é um passo separado, claramente anónimo, e pode ser saltado.

#### Fluxo B — Confirmação da contraparte

```text
Precisa de si
  “A {empresa} comunicou um negócio de {valor} fechado a {data}.”
  [Ver detalhes]  [Confirmar negócio]  [Contestar]

Confirmar:
  “Confirma que fechou este negócio com {empresa} por {valor}?”
  [Voltar] [Confirmar negócio]

Contestar:
  “Porque está a contestar?” (motivo obrigatório)
  [Voltar] [Enviar contestação]
```

Depois de confirmar: mostrar `CONFIRMED`, comissão e estado da fatura a ambas
as partes; pedir feedback aos dois lados. Depois de contestar: `DISPUTED`,
fila de admin, sem formulário de report.

#### Fluxo C — Feedback

**Decisão revista:** as três dimensões passaram a estar sempre visíveis e
obrigatórias; o passo “Quer detalhar?” foi removido.

1. Classificação geral 1–5 (obrigatória).
2. Comunicação, qualidade e prazos 1–5 (obrigatórias).
3. Comentário e recomendação opcionais, com a nota de privacidade.
4. “Agora não” e “Lembrar mais tarde” (7 dias) em vez de insistência
   imediata.

Isto reduz o custo de conclusão e melhora a qualidade dos dados.

#### Fluxo D — Cancelar/recusar

- **Recusar recebido:** confirmação com consequência específica (“Os contactos
  não serão revelados”), motivo opcional. O servidor já tem a transição.
- **Cancelar negócio em contacto (feito):** `intro.cancel` permite a qualquer
  das partes passar `ACCEPTED` → `CANCELLED` antes de existir report. A
  `activeKey` é limpa para permitir um novo pedido mais tarde.
- **Cancelar pedido enviado (pendente):** o requerente ainda não tem uma ação
  própria. O servidor permite “recusar” o pedido (`intro.ts`), mas o estado
  ficaria `DECLINED`, não “cancelado”.
- **Aceitar:** confirmar com o texto que já existe em
  `messages/pt.json:974-975` (`acceptDialogTitle`/`acceptDialogDescription`),
  mas que não é usado. Aceitar revela contacto e é uma decisão com
  consequências; merece confirmação.

### 6.5 O que não construir já

- **Gestão do intervalo entre contacto e fecho** (negociação, estágios,
  follow-up). A Fase 1 é pedido → contacto → fecho; o report é o fecho.
- Deal room completo com marcos, pagamentos, documentos e chat. A operação
  ainda é concierge; a UI não deve prometer escrow nem “retenção manual”
  (`messages/pt.json:1069-1146`).
- Duas reputações em paralelo (`Review` + `OpportunityFeedback`). Escolher
  uma.
- Formulário de report como um fluxo completo “Como terminou?”. Nesta
  iteração ficou num diálogo focado; perdido/em conversa continuam em aberto.

---

## 7. Proposta de página

### 7.1 Estrutura

Hoje a página não renderiza o subtítulo que já existe em
`messages/pt.json:937`; o primeiro elemento é a toolbar de pastas
(`company/deals/page.tsx:94`). Isto remove o enquadramento e faz a página
parecer uma caixa de email.

```text
Negócios
O que precisa de si, o que está em conversa e o que já fechou.
[Ver correspondências]

Precisa de si (3)
  • 2 pedidos a expirar
  • 1 negócio a confirmar
  [cartões com ação primária]

[Recebidos 2] [Enviados 1] [Em contacto 4] [Fechados 12]

(lista de cartões)
```

- A fila **Precisa de si** é a primeira coisa. Agrega: pedidos recebidos por
  responder, reports por confirmar, feedback em atraso. Ordenar por urgência
  (expiração, confirmação pendente), não por data de criação.
- As tabs são estágios, não pastas de email: “Recebidos”, “Enviados”, “Em
  contacto”, “Fechados”. Recusados e expirados vivem em “Fechados” com um
  filtro “Sem acordo” (ou numa tab “Histórico”, se houver volume).
- Cada cartão tem uma ação primária e um link “Ver detalhes”. O detalhe pode
  ser uma rota `/company/deals/[id]` ou um painel lateral com URL própria; a
  rota é melhor para voltar, atualizar e partilhar ligações diretas.
- No mobile, a ação primária tem de estar visível sem percorrer os termos:
  topo do cartão ou barra de ação no fundo, com alvo de toque de 44 px.
- O detalhe mostra: contexto do pedido, mensagem, termos, contratos, contacto,
  histórico, report/confirmação, feedback.

### 7.2 Cartão por estado

| Estado | Conteúdo | Ação primária | Ação secundária |
|---|---|---|---|
| Recebido pendente | Prazo, listagem do requerente, pedido, perfil cego | Aceitar e revelar contactos | Recusar; ver detalhes |
| Enviado pendente | Listagem alvo, mensagem enviada, prazo | (sem ação principal) | Cancelar; ver detalhes |
| Em contacto | Contraparte, contactos, “em contacto desde” | Como terminou? | Avaliar; ver detalhes |
| Report pendente | Valor, data, “a aguardar confirmação” | (sem ação) | Ver detalhes; contactar suporte |
| Confirmação pendente | Quem reportou, valor, data | Confirmar negócio | Contestar; ver detalhes |
| Fechado | Valor, comissão, estado, fatura | (sem ação) | Ver detalhes |
| Expirado/recusado | Estado, motivo/data | Procurar outra correspondência | Ver detalhes |

### 7.3 Estados e erros

| Estado | O que mostrar | O que fazer |
|---|---|---|
| **Primeiro uso** | Explicar como nasce um pedido; CTA para correspondências | Não mostrar “Sem pedidos” seco |
| **Tudo tratado** | “Tudo em dia. Os contactos aceites estão em Em contacto.” | CTA para “Em contacto” |
| **Loading** | Skeleton com a forma dos cartões | Não bloquear a página toda |
| **Erro recuperável** | “Não foi possível carregar os negócios.” + tentar novamente | Error boundary/retry |
| **Parcial** | Mostrar o que carregou; marcar o que falhou | Não derrubar a página por uma query |
| **Read-only (viewer)** | Estado sem botões de escrita; explicar quem pode agir | Não mostrar ação que o servidor vai recusar |
| **Expirado** | Estado + CTA “Procurar outra correspondência” | Não deixar cartão morto |
| **Recusado** | Estado + CTA “Procurar outra correspondência” | Idem |
| **Report pendente** | “A aguardar confirmação de X” + data | Não mostrar formulário outra vez |
| **Contestado** | Estado + motivo + “A equipa vai mediar” | Não mostrar confirmação |
| **Sem contrato** | ContractGate (já existe) | Manter |
| **Sem organização** | ActivateCompany (já existe) | Manter |

### 7.4 Copy sugerida

| Onde | Antes | Proposta |
|---|---|---|
| Subtítulo da página | Não é renderizado (copy em `messages/pt.json:937`) | “O que precisa de si, o que está em conversa e o que já fechou.” |
| Tabs | Recebidos / Enviados / Em progresso | Recebidos / Enviados / Em contacto / Fechados |
| Aceitar | “Aceitar” | “Aceitar e revelar contactos” |
| Recusar | “Recusar” | “Recusar pedido” + confirmação |
| Enviado | “A aguardar a outra empresa” | “Aguarda resposta · expira em 6 dias” + “Cancelar pedido” |
| Report | “Comunicar negócio fechado” | “Como terminou?” |
| Passo 1 | — | “Fechámos negócio / Não avançámos / Ainda em conversa” |
| Report pendente | — | “Negócio comunicado. A aguardar confirmação de {empresa}.” |
| Confirmar | — | “Confirmar negócio” / “Contestar” |
| Feedback | “Deixar feedback” | “Avaliar contacto” |
| Feedback pendente | “Feedback pendente” | “Como foi o contacto?” (só após resultado ou 7 dias) |
| Expirado | “Expirou a {data}” | “Este pedido expirou.” + CTA |

---

## 8. Prioridades

### P0 — antes de continuar a acrescentar funcionalidades

| # | Melhoria | Estado | Impacto | Esforço | Ficheiros principais |
|---|---|---|---|---|---|
| 1 | Contexto do pedido: ecrã de matching + listagem do requerente sem título; mensagem própria em enviados | Feito | Qualidade das aceitações; confiança | M | `deals/intro.ts` (DTO), `presenters.ts`, `intro-card.tsx` |
| 2 | Cartão action-first; remover ruído; termos no detalhe | Feito | Clareza; menos esforço | M | `intro-card.tsx`, `introductions-view.tsx` |
| 3 | Estado do report + confirmação/contestação pela contraparte | Feito | Confiança; ciclo fechado | L | `intro.ts`, `commissions/service.ts`, `deal-report-panel.tsx` |
| 4 | Report: EUR apenas, default de data, política dinâmica, esconder após report | Parcial | Correção; menos erros | S/M | `report-deal-form.tsx`, `actions.ts`, messages |
| 5 | Read-only para viewer; confirmar aceitar/recusar; cancelar enviado | Parcial | Permissões; menos frustração | S | `company/deals/page.tsx`, `intro-card.tsx`, `intro.ts` |

### P1 — a seguir

| # | Melhoria | Estado | Impacto | Esforço |
|---|---|---|---|---|
| 6 | Fila “Precisa de si” + tabs por estágio + prazos relativos | Parcial | Triagem; urgência | M |
| 7 | Fluxo “Como terminou?” (ganho/perdido/em conversa) | Pendente | Dados de resultado; menos formulários | L |
| 8 | Feedback com 3 dimensões obrigatórias + momento pós-resultado | Feito | Conclusão; qualidade | M |
| 9 | Notificação/digest para pedidos e reports | Pendente | Fluxo deixa de morrer | M |
| 10 | Empty/expired/declined/read-only states | Parcial | Perceção de produto acabado | S |

### P2 — quando houver validação

| # | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 11 | Detalhe com histórico e registo de eventos | Contexto; suporte | M |
| 12 | Registo leve de oportunidade (valor, estágio, acompanhamento) | Pipeline; previsão | L |
| 13 | Deal room completo (marcos, pagamentos, documentos) | Só se a operação exigir | XL |
| 14 | Paginação/pesquisa na lista | Escala | S/M |

> **Decisão atual:** 12 e 13 estão fora de âmbito enquanto o intervalo entre
> contacto e fecho não for gerido. A prioridade é o loop
> pedido → contacto → fecho, não um pipeline ou um deal room.

---

## 9. Métricas para validar

| Etapa | Métrica | Porque importa |
|---|---|---|
| Pedido → resposta | % de pedidos respondidos; tempo mediano até à primeira resposta | Mede se a inbox é vista e se o pedido explica o suficiente |
| Pedido → expiração | % de pedidos expirados | Mede fricção e falta de notificação |
| Aceitação → contacto | % de aceites com contacto revelado | Mede contratos e clareza |
| Contacto → report | % de contactos que chegam a report; dias medianos | Mede o meio do funil |
| Report → confirmação | % confirmados; % contestados; dias medianos | Mede confiança e fricção |
| Feedback | % de conclusão; tempo até feedback; distribuição | Mede se o pedido é leve e bem timing |
| Suporte | tickets “não sei como fechar” / “não vejo o estado” | Mede lacunas de fluxo |

Sem baseline, o objetivo da primeira iteração é **medir**, não atingir metas.

---

## 10. Decisões a fechar

1. **Negócios é uma inbox ou um pipeline?** Recomendação: pipeline com uma
   fila de triagem no topo. A inbox é a entrada, não a página toda.
2. **A confirmação da contraparte é obrigatória?** O servidor já a permite; se
   for para usar, precisa de UI, notificação e estado. Se não for, remover a
   promessa “bilateral” da copy e assumir o admin como backstop.
3. **O feedback é sobre o contacto ou sobre o negócio?** Escolher um; não
   manter `OpportunityFeedback` e `Review` a prometer coisas diferentes.
4. **A comissão é sobre o valor comunicado ou o valor pago?** A copy viva diz
   comunicado; a documentação e a copy do deal room dizem pago. Fixar a base.
5. **A mensagem pode ser mostrada antes da aceitação?** Se não, o destinatário
   continua a decidir às cegas. A alternativa segura é campos estruturados +
   redação de contactos, não ocultação total.
6. **Quem pode agir?** Viewers vêem ou não vêem negócios? Se vêem, a UI tem de
   ser read-only e explicar quem pode agir.
7. **O deal room completo entra na Fase 1?** Se não, remover/ocultar a copy e
   os tipos que o prometem. Se sim, planear a operação (milestones,
   pagamentos, documentos) antes da UI.

---

## Anexo — Mapa de evidências

| Achado | Evidência |
|---|---|
| Inbox mostra listagem alvo, não a do requerente | `src/server/modules/deals/intro.ts:100-133`; `src/features/deals/components/intro-card.tsx:151-156` |
| `requesterListingId` é lido mas não projetado | `src/server/modules/deals/intro.ts:55`, `:100-133` |
| Mensagem oculta para ambos os lados antes da aceitação | `src/server/modules/deals/intro.ts:350-353`; `src/features/deals/presenters.ts:319-321` |
| Perfil cego só com país/certificações | `src/server/modules/deals/intro.ts:83-99`; `src/features/deals/components/blind-company-profile.tsx` |
| `requestedBy` é sempre nulo | `src/features/deals/presenters.ts:317-318`; `src/features/deals/components/intro-card.tsx:178-184` |
| Contratos e termos repetidos em cada cartão | `src/features/deals/components/intro-card.tsx:203-216` |
| Datas absolutas em vez de relativas | `src/features/deals/components/intro-card.tsx:171-200` |
| Contagens misturam pendentes com recusados/expirados | `src/features/deals/components/introductions-view.tsx:48-57` |
| Report inline e sem estado | `src/features/commissions/components/report-deal-form.tsx:75-213`; `src/server/modules/deals/intro.ts:100-133`; `src/features/commissions/actions.ts:145-163` |
| Report único por introdução | `src/server/modules/commissions/service.ts:282-342` |
| Contraparte pode confirmar/contestar no serviço, mas não na UI | `src/server/modules/commissions/service.ts:389-522`; `src/server/api/root.ts:15-28` |
| Admin confirma/contesta/fatura | `src/features/commissions/admin-actions.ts:92-170` |
| Formulário aceita 4 moedas; comissão é EUR | `src/features/commissions/components/report-deal-form.tsx:152-159`; `src/server/modules/deals/commission.ts:9-14` |
| Política hardcoded na copy | `messages/pt.json` (`Commissions.report.policyHint`) |
| Feedback pedido a todos os aceites | `src/server/modules/feedback/service.ts:453-462`; `src/features/deals/components/introductions-view.tsx:65-70`, `:197-225` |
| Feedback com 6 inputs | `src/features/feedback/components/feedback-dialog.tsx:242-343` |
| Copy de aceitação existe mas não é usada | `messages/pt.json:974-975` |
| Copy/tipos de deal room sem UI | `messages/pt.json:1069-1146`; `prisma/schema.prisma:631-764` |
| Sem router de deals | `src/server/api/root.ts:15-28` |
| Página não passa o papel/canWrite para a vista | `src/app/[locale]/(app)/company/deals/page.tsx:96-107`; `src/features/deals/components/introductions-view.tsx:32-35` |
