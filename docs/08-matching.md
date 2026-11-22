# 08 — Sistema de Matching

> Como o sistema encontra correspondências entre ofertas e necessidades, como pontua e como explica o resultado.

---

## 1. Objetivos e não-objetivos

**Objetivos**

1. Encontrar candidatos que **cumpram requisitos obrigatórios**.
2. **Classificar** candidatos por compatibilidade.
3. **Explicar** cada resultado com razões concretas.
4. Tratar **dados incompletos** com honestidade (desconhecido ≠ incompatível).

**Não-objetivos (nesta fase)**

- Prever probabilidade de sucesso comercial.
- Usar LLM para calcular cada correspondência.
- Otimizar para volume massivo antes de haver dados reais.

> **Importante:** a percentagem de matching representa **compatibilidade segundo as regras atuais**, não uma probabilidade de sucesso.

---

> **Estado da implementação (2026-11):** o código atual (`matching/service.ts` e `score.ts`) seleciona candidatos por `status`, categoria e organização, e pontua os atributos da categoria. Capacidade, localização e certificações só entram se forem atributos pontuados; ainda não há filtro geográfico. Os pesos são 1,5 (obrigatório) / 1 (opcional) no código, e `confidence = coverage`. Este documento descreve o **alvo**; as diferenças estão listadas em [17 §2.5](./17-pesquisa-vector-search.md#25-matching-em-uma-página).

## 2. Pipeline

```mermaid
flowchart LR
    A[Necessidade] --> B[Etapa 1<br/>Selecionar candidatos]
    B --> C[Etapa 2<br/>Pontuar compatibilidade]
    C --> D[Etapa 3<br/>Gerar explicação]
    D --> E[Etapa 4<br/>Avaliar cobertura e confiança]
    E --> F[(matches)]
    F --> G{Acesso?}
    G -- autorizado --> H[Devolver contacto]
    G -- não autorizado --> I[Ocultar / pedir desbloqueio]
```

Implementação **determinística em TypeScript** na primeira versão ([04](./04-principios-implementacao.md), [11](./11-planeamento.md)).

---

## 3. Etapa 1 — Filtros obrigatórios

Eliminam ou separam candidatos que **não cumprem requisitos duros**. Os critérios são **configuráveis e explícitos** por categoria.

| Filtro | Exemplo |
|---|---|
| Categoria compatível | Produção CNC só com produção CNC |
| Capacidade suficiente | Capacidade mensal ≥ volume necessário |
| Localização dentro do limite | Distância ≤ raio definido |
| Certificações obrigatórias | ISO 9001 exigida e presente |
| Outras restrições da categoria | Material obrigatório, dimensão mínima |

**Regra:** um requisito **obrigatório** falhado **exclui** o candidato. Uma **preferência** apenas reduz a pontuação.

> Distinção entre **requisito** e **preferência** em [05 §7 — F-NEED-04](./05-funcionalidades.md#f-need-04--requisitos-obrigatórios-explícitos--mvp).

---

## 4. Etapa 2 — Cálculo de compatibilidade

Pontuação calculada a partir de fatores ponderados:

| Fator | Descrição | Exemplo de peso |
|---|---|---|
| Compatibilidade técnica | Tipo de produção, materiais, tolerâncias | Alto |
| Capacidade disponível | Folga entre capacidade e volume necessário | Alto |
| Volume necessário | Ajuste ao lote mínimo/máximo | Médio |
| Localização | Proximidade dentro do raio aceitável | Médio |
| Certificações | Correspondência de certificações exigidas | Médio |
| Preço / intervalo de preço | Se declarado | Variável |
| Prazo de execução | Adequação ao prazo necessário | Variável |

**Regras:**

- Os **pesos dependem da categoria e das necessidades** do produto.
- Os pesos são **dados configuráveis**, não constantes espalhadas pelo código.
- Resultado normalizado em `[0,1]` (apresentado como percentagem).

### Fórmula (pseudo-código)

```text
score = Σ (peso_fator × valor_normalizado_fator) / Σ (pesos dos fatores avaliáveis)
```

Onde `valor_normalizado_fator ∈ [0,1]` e fatores **não avaliáveis** (dados em falta) **não penalizam** — afetam a **cobertura** e a **confiança** (ver §6).

---

## 5. Etapa 3 — Explicação

Cada resultado apresenta **razões concretas**. Para suportar i18n, a explicação é armazenada como **códigos/keys com parâmetros**, e é a UI que traduz — **nunca** se guardam frases traduzidas na base de dados.

Exemplos de razões (a UI renderiza a partir das chaves):

- `factors.materials.match` → "Compatibilidade elevada de materiais."
- `factors.capacity.sufficient` → "Capacidade suficiente para o volume pedido."
- `factors.certifications.match` com `{ certification: "ISO 9001" }`
- `factors.location.within` com `{ km: 40 }`
- `factors.leadTime.unknown` → "Informação ainda por confirmar: prazo de execução."

A explicação é guardada em `matches.explanation` (`JSONB`) e devolvida pela API.

Estrutura proposta de `explanation`:

```json
{
  "compatibility": 0.82,
  "factors": [
    { "key": "materials", "labelKey": "factors.materials", "value": 0.95, "weight": 0.3, "status": "match", "params": {} },
    { "key": "capacity", "labelKey": "factors.capacity", "value": 0.9, "weight": 0.25, "status": "match", "params": {} },
    { "key": "certifications", "labelKey": "factors.certifications", "value": 1.0, "weight": 0.2, "status": "match", "params": { "certification": "ISO 9001" } },
    { "key": "leadTime", "labelKey": "factors.leadTime", "value": null, "weight": 0.1, "status": "unknown", "params": {} }
  ]
}
```

`status` ∈ `match` · `partial` · `mismatch` · `unknown`. O `labelKey` resolve para `messages/<locale>.json` ([09 §10](./09-frontend.md#10-i18n-e-formatação)).

---

## 6. Compatibilidade, cobertura e confiança

Três medidas **separadas** (guardadas em `matches`):

| Medida | Responde a | Cálculo |
|---|---|---|
| **Compatibilidade** (`compatibilityScore`) | "Quão adequado é, nos fatores conhecidos?" | Média ponderada dos fatores avaliáveis |
| **Cobertura** (`coverageScore`) | "Quanta informação relevante está preenchida?" | Peso dos fatores avaliáveis / peso total |
| **Confiança** (`confidenceScore`) | "Quão fiável é este resultado?" | Derivada da cobertura + qualidade/verificação dos dados |

**Porquê separar:** um resultado pode ter compatibilidade alta mas cobertura baixa — ou seja, parecer bom com pouca informação. A interface DEVE comunicar esta diferença.

---

## 7. Tratamento de dados incompletos (detalhe)

1. **Atributo em falta = desconhecido**, não incompatível.
2. **Nunca inventar valores** para completar o cálculo.
3. Requisito obrigatório em falta → o candidato é sinalizado como **por confirmar** (não necessariamente excluído, conforme a categoria).
4. Quando a ambiguidade é relevante, o sistema **pede confirmação ao utilizador**.
5. A interface mostra explicitamente o que falta e quanto isso afeta a confiança.

---

## 8. Pesos e configuração

- Os pesos por categoria e por tipo de necessidade são **configuráveis**.
- Localização e formato propostos: guardados em configuração/`JSONB` associado à categoria (definido na conceção do módulo `matching`).
- Alterar pesos **não** implica alterar código nem migrar tudo — apenas atualizar configuração e recalcular.

> Forma concreta de armazenamento dos pesos é decisão de implementação; deve permanecer configurável ([04 §13](./04-principios-implementacao.md#13-documentação-e-evolução)).

---

## 9. Persistência

| Tabela | Papel |
|---|---|
| `matches` | Resultado calculado: oferta, necessidade, pontuações, explicação, data |
| `match_access` | Direito de **aceder a informação protegida** associada à correspondência |

**Separação crítica:** o cálculo do matching **não** concede acesso. Ver [06 §5](./06-modelo-de-dados.md#5-tabelas--futuras).

Estratégia de cálculo (proposta):

- Cálculo **sob pedido** (quando o utilizador consulta) e/ou pré-cálculo em lote.
- Resultados têm `calculatedAt`; tornam-se obsoletos quando oferta/necessidade mudam (recalcular).
- Não introduzir `jobs` distribuídos na primeira versão ([11 §6](./11-planeamento.md#6-o-que-não-fazer-agora)).

---

## 10. Acesso e monetização

| Nível | O que é visível |
|---|---|
| **Gratuito** | Compatibilidade, explicação limitada, dados públicos |
| **Pago / desbloqueado** | Detalhes adicionais, contactos, comparações avançadas |

**Regra de ouro:** os contactos protegidos **nunca** são enviados ao cliente antes de o servidor confirmar o acesso ([10 §9](./10-seguranca.md#9-exposição-de-dados-protegidos-e-contactos)). A interface pode **ocultar** botões, mas isso **não substitui** a autorização no servidor.

### Plano gratuito (MVP)

| Limite | Valor |
|---|---|
| Ofertas não arquivadas por empresa | 3 |
| Necessidades não arquivadas por empresa | 3 |
| Desbloqueios de contacto por mês | 5 |

### Fluxo de desbloqueio

1. `match.list` calcula as correspondências e devolve `contactUnlocked` por par, sem contactos.
2. `match.unlockContact({ offerId, needId })` valida sessão, organização, papel (`owner`/`admin`/`member`), par ativo entre empresas diferentes, quota mensal e existência de contactos.
3. O par é persistido em `matches` (upsert) e o acesso em `match_access` (`accessType = CONTACT`).
4. A operação é idempotente: repetir não duplica o acesso nem consome quota.
5. `match.contact({ offerId, needId })` devolve o contacto apenas com acesso válido; `match.contactQuota` expõe a quota restante.

Contactos protegidos: `contactName`, `contactEmail` e `contactPhone` (em `organization.metadata`). O website da empresa continua a ser informação pública do perfil. Publicações, perfis e listagens nunca incluem `metadata` nos `select` públicos.

---

## 11. Testes e casos-limite

| Caso | Comportamento esperado |
|---|---|
| Dados completos e compatíveis | Compatibilidade alta, cobertura alta, confiança alta |
| Dados incompletos | Não penalizar como incompatível; reduzir cobertura/confiança |
| Requisito obrigatório falhado | Excluir da lista de candidatos |
| Requisito obrigatório em falta | Sinalizar "por confirmar" |
| Nenhum candidato | Explicar por que motivo (ex.: sem geografia, categoria) |
| Oferta/necessidade alterada após cálculo | Resultado considerado desatualizado |
| Valores fora de regras de validação | Erro na publicação, não no matching |

---

## 12. Evolução com IA

A IA entra **depois** do matching determinístico estabilizar, para:

- Extrair atributos de descrições em linguagem natural.
- Sugerir categorias.
- Identificar campos em falta.
- Validar ou normalizar valores.
- Ajudar a preencher ofertas/necessidades.
- Melhorar a pesquisa semântica (embeddings).

**Regras:** dados extraídos por IA são **validados** e, quando necessário, **confirmados pelo utilizador**. Se surgir necessidade real, considerar um serviço Python separado ([12](./12-decisoes-abertas.md)).

---

## 13. Documentos relacionados

- [05 — Funcionalidades](./05-funcionalidades.md) · [06 — Modelo de dados](./06-modelo-de-dados.md)
- [07 — API](./07-api.md) · [10 — Segurança](./10-seguranca.md) · [11 — Planeamento](./11-planeamento.md)
