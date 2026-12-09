# 15 — Mockups do MVP

> Documento de trabalho da branch `feat/mockups-mvp`.
>
> **Objetivo:** deixar os cinco ecrãs essenciais do MVP visualmente prontos para
> screenshots de relatório, com dados de demonstração realistas. O backend pode
> ficar simplificado ou estático; o critério é o aspeto visual e a coerência da
> narrativa de produto.
>
> Este documento **fecha quando os screenshots estiverem tirados**. Até lá, a
> checklist final fica aberta.

---

## 1. Âmbito

Apenas os cinco ecrãs essenciais definidos para o relatório:

| # | Ecrã | Rota | Papel na narrativa |
|---|---|---|---|
| 1 | Landing | `/[locale]` | Problema e proposta de valor |
| 2 | Mercado — Ofertas | `/[locale]/market?tab=offers` | Liquidez e descoberta |
| 3 | Detalhe de oferta | `/[locale]/offers/[id]` | Atributos técnicos + contacto protegido |
| 4 | Mercado — Para ti | `/[locale]/market` | Motor de matching e explicação |
| 5 | Dashboard da empresa | `/[locale]/company` | Gestão do dia-a-dia |

> O mercado passou a ser uma única entrada com três tabs: **Para ti**
> (correspondências), **Ofertas** e **Necessidades**. As rotas antigas
> `/offers`, `/needs` e `/discover` redirecionam para a tab correspondente.

Ecrãs de apoio (não prioritários): necessidades, perfil público da empresa,
formulário de criação, equipa, autenticação.

**Fora do âmbito:** 2FA, export RGPD, verificação de email, gestão de sessões,
eliminação de conta, rate limiting, administração/moderação, i18n detalhado e
estados de erro/loading como ecrãs próprios.

---

## 2. Princípios

- O relatório mostra **produto**, não infraestrutura.
- Dados inventados são bem-vindos; o importante é parecer real e completo.
- Não introduzir padrões visuais novos: usar os tokens de `globals.css` e os
  componentes de `src/components/ui`.
- Manter `pt` como locale dos screenshots.
- Cada ecrã deve funcionar a 1440×900 e a 390×844.
- O badge de desenvolvimento do Next.js deve desaparecer nos screenshots.

---

## 3. Dados de demonstração

Script: `prisma/seed-mockups.ts` (executar com `pnpm db:seed:mockups`).

### 3.1 Empresas

| Empresa | Localização | Papel no mockup |
|---|---|---|
| Oficina Demo | Braga | Empresa do utilizador demo; tem oferta e necessidade ativas |
| Metalúrgica do Ave | Guimarães | Oferta de torneamento + necessidade de fresagem |
| Precisão Norte | Porto | Oferta de fresagem 5 eixos |
| Armazéns Norte | Maia | Ofertas de armazenagem |
| Logística Douro | Gaia | Necessidade de armazenagem |
| Maquinaria Lima | Leiria | Ofertas de equipamento |
| Construções Silva | Aveiro | Necessidade de equipamento |
| Cerâmica do Vouga | Aveiro | Necessidade de fresagem |

### 3.2 Catálogo

As três categorias já existentes: `producao-cnc`, `armazenagem`, `equipamento`.

### 3.3 Publicações

- 43 ofertas ativas, com atributos completos (capacidade, materiais,
  certificações, quantidade mínima, área, temperatura, disponibilidade).
- 24 necessidades ativas, com requisitos coerentes com as ofertas.
- 24 empresas no total: 8 explícitas e 16 geradas a partir de modelos.
- Pelo menos 3 correspondências fortes para a Oficina Demo, com scores
  diferentes, para o ecrã de matching não ficar vazio.

### 3.4 Utilizadores de demonstração

- Email: `demo@capcapacity.pt`
- Palavra-passe: `demo12345`
- Empresa: Oficina Demo (`owner`)

Segunda conta, com correspondências e o outro lado do mercado:

- Email: `metalurgica@capcapacity.pt`
- Palavra-passe: `demo12345`
- Empresa: Metalúrgica do Ave (`owner`)

Terceira conta, para demonstrar quem acabou de se registar e ainda não assinou
o contrato da plataforma:

- Email: `nova@capcapacity.pt`
- Palavra-passe: `demo12345`
- Empresa: Vértice Industrial (`owner`)
- Sem ofertas, necessidades, correspondências ou contrato aceite. O mercado
  continua visível, mas correspondências, contactos e publicação pedem a
  assinatura do contrato em `/company/contract`.

> O script limpa os dados de domínio existentes (organizações, ofertas,
> necessidades, matches e acessos) antes de recriar o cenário. Não apaga
> utilizadores, mas recria a associação do utilizador demo. Para recriar apenas
> a terceira conta, sem tocar nas restantes, usar `pnpm db:seed:new-company`.

---

## 4. Especificação por ecrã

### 4.1 Landing

- [x] Estrutura atual mantida.
- [x] Faixa de métricas inventadas (empresas, ofertas, horas de capacidade,
      correspondências).
- [ ] Revisão final de copy e espaçamento.

### 4.2 Marketplace de ofertas

- [x] Grelha de cartões em vez de lista editorial.
- [x] Cartão com: categoria, percentagem de match, título, descrição curta,
      atributos-chave, empresa, localização, distância e verificação.
- [x] Filtros laterais: pesquisa, categoria, localização, distância, tipo,
      material, capacidade mínima, certificações, temperatura, disponibilidade
      e apenas empresas verificadas.
- [x] Contagem de resultados e ordenação por match, data, capacidade, distância
      ou título.
- [x] Estado vazio e loading coerentes.
- [x] Dados de demonstração carregados.

### 4.3 Detalhe de oferta

- [x] Layout de duas colunas com painel sticky.
- [x] Atributos com nome legível e unidade (não a chave técnica).
- [x] Cartão da empresa com nome, website, localização e descrição.
- [x] Painel de contacto protegido com CTA para as correspondências; website público.
- [x] Bloco de ofertas/necessidades semelhantes.
- [x] Dados de demonstração carregados.

### 4.4 Correspondências

- [x] Cabeçalho com resumo (total, melhor score, média).
- [x] Cartão com score em destaque, três medidas e explicação por fator.
- [x] Comparação “oferecido vs. necessário” nos fatores.
- [x] Contacto da contraparte visível diretamente no cartão.
- [x] Destaque visual para a melhor correspondência.
- [x] Contraparte com nome da empresa e link para o perfil.
- [x] Dados de demonstração carregados.

### 4.5 Dashboard da empresa

- [x] `/company` passa a ser a visão geral.
- [x] Perfil move-se para `/company/profile`.
- [x] Navegação da empresa atualizada.
- [x] KPIs: ofertas ativas, necessidades ativas e correspondências.
- [x] Correspondências recentes.
- [x] Estado de completude do perfil.
- [x] Ações rápidas.
- [x] Dados de demonstração carregados.

---

## 5. Alterações técnicas de apoio

- [x] `prisma/seed-mockups.ts` + script `db:seed:mockups`.
- [x] Consultas públicas passam a devolver definições de atributos e perfil da
      empresa (para rótulos e localização).
- [x] Explicação do matching passa a incluir os valores comparados.
- [x] Nova rota `/company/profile`; `/company` passa a dashboard.
- [x] Textos novos em `messages/pt.json` e `messages/en.json`.
- [x] Badge de desenvolvimento do Next.js desligado para screenshots.

---

## 6. Como correr

```bash
pnpm install
docker compose up -d
pnpm db:generate
pnpm db:deploy
pnpm db:seed:mockups
pnpm dev
```

Entrar com `demo@capcapacity.pt` / `demo12345`.

Para a conta sem contrato: `nova@capcapacity.pt` / `demo12345`.

Para recriar apenas essa conta, sem limpar o resto do cenário:

```bash
pnpm db:seed:new-company
```

---

## 7. Checklist de screenshots

> Preencher à medida que os screenshots são tirados. Este documento só é
> considerado concluído quando esta secção estiver completa.

### Desktop — 1440×900, escala 2x

- [ ] Landing (full page)
- [ ] Marketplace de ofertas
- [ ] Detalhe de oferta
- [ ] Correspondências
- [ ] Dashboard da empresa

### Mobile — 390×844, escala 2x

- [ ] Landing
- [ ] Marketplace de ofertas
- [ ] Correspondências
- [ ] Dashboard da empresa

### Qualidade

- [ ] Sem badge de desenvolvimento do Next.js
- [ ] Sem dados de teste (“Oferta pública 1792…”, “teste”, “wert”)
- [ ] Nomes, localizações e unidades coerentes
- [ ] Locale `pt` em todos os ecrãs
- [ ] Nenhum ecrã vazio nos cinco essenciais

---

## 8. Definição de pronto

- [x] Os cinco ecrãs estão visualmente implementados.
- [x] Os dados de demonstração enchem listagens, detalhe e matching.
- [x] `pnpm typecheck`, `pnpm lint` e `pnpm build` passam.
- [ ] Screenshots tirados (secção 7).
- [ ] Documento revisto e fechado.
