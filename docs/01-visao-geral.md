# 01 — Visão Geral

> Documento de entrada. Define o problema, o âmbito, os atores e o vocabulário comum do projeto.

---

## 1. Resumo

A **CapCapacity** é uma plataforma B2B que liga empresas com **capacidade disponível** a empresas que **precisam dessa capacidade**. Funciona como um marketplace de capacidade ociosa: em vez de comprar ou construir novos recursos, uma empresa encontra capacidade subutilizada noutra empresa.

---

## 2. Problema

Existem, em simultâneo:

- Empresas com **capacidade subutilizada** — máquinas paradas, armazém vazio, equipamento pouco usado, turnos livres.
- Empresas que **precisam de capacidade** — para produzir, armazenar ou operar, mas sem justificação para investir em recursos próprios.

O problema é de **descoberta e confiança**: não existe um local estruturado onde estas duas partes se encontrem, comparem compatibilidade e estabeleçam contacto. A informação relevante é heterogénea (cada tipo de capacidade tem atributos diferentes) e dispersa.

**Consequências atuais:** capacidade desperdiçada, subcontratação ineficiente, procura resolvida por contactos informais, falta de critérios objetivos de comparação.

---

## 3. Solução proposta

Uma plataforma que:

1. **Descreve capacidade de forma estruturada** — perfis de empresa, ofertas e necessidades, com **categorias** e **atributos configuráveis**.
2. **Encontra correspondências** — um motor de `matching` que filtra por requisitos obrigatórios e calcula uma pontuação de compatibilidade, com explicação dos fatores.
3. **Partilha o contacto com correspondências** — os dados de contacto são partilhados com empresas que tenham uma correspondência ativa, garantindo privacidade fora desses pares.
4. **Escala em complexidade** — começa como uma aplicação Next.js modular e evolui por adição de módulos, sem reescrita.

---

## 4. Proposta de valor

| Ator | Valor |
|---|---|
| Empresa com capacidade livre | Monetiza capacidade que hoje está parada; visibilidade junto de compradores. |
| Empresa que precisa de capacidade | Encontra fornecedores alternativos com critérios objetivos, mais rápido. |
| Utilizador (intra-empresa) | Gere ofertas/necessidades e contactos da sua empresa num só lugar. |
| Plataforma | Gera receita via subscrições. |

---

## 5. Âmbito

### 5.1 Dentro do âmbito (MVP)

- Registo, login, logout, verificação de email e recuperação de palavra-passe — **via Better Auth**.
- Perfis de empresa (organizações) e gestão de equipa com papéis — **plugin de organizações do Better Auth** + perfil de domínio.
- Categorias e definições de atributos configuráveis.
- Publicação de **ofertas** e **necessidades** com atributos flexíveis (`JSONB`).
- Pesquisa e filtros básicos.
- Matching determinístico com compatibilidade, cobertura, confiança e explicação.
- Visualização de resultados e **contactos da contraparte**.
- Área administrativa mínima.
- Interface **internacionalizada** em português (`pt`) e inglês (`en`), com formatação de datas/números por locale.
- Execução local reprodutível via Docker + PostgreSQL.

### 5.2 Fora do âmbito (nesta fase)

- Aplicações móveis nativas.
- Mensagens/chat em tempo real.
- API REST/OpenAPI pública (o contrato interno é tRPC).
- Integrações de pagamento reais com fornecedor definitivo.
- Tradução automática de conteúdo gerado por utilizadores (o conteúdo é apresentado no idioma em que foi escrito).
- Tradução do catálogo (categorias/atributos) além do locale por omissão — prevista como `Pós-MVP`.
- IA de extração/pesquisa semântica (prevista, não implementada).
- `PostGIS`, `pgvector` e pesquisa geográfica avançada.
- Microserviços, Kubernetes, `Redis` e sistemas de `jobs` distribuídos.
- Múltiplas empresas por utilizador (Pós-MVP).
- Mais de dois locales iniciais.

> Ver [12 — Decisões abertas](./12-decisoes-abertas.md) para o que fica deliberadamente por decidir.

---

## 6. Atores e papéis

### 6.1 Atores

- **Visitante** — não autenticado; consulta a landing page e as páginas institucionais, mas não o mercado nem os dados de empresas.
- **Utilizador** — autenticado; pertence a uma ou mais empresas.
- **Empresa (organização)** — entidade organização; contexto de isolamento de dados (*tenant*).
- **Administrador da plataforma** — gere categorias, atributos, moderação e suporte.

### 6.2 Papéis dentro de uma empresa

Geridos pelo plugin de organizações do Better Auth e configurados com *access control*:

| Papel | Pode |
|---|---|
| `owner` | Tudo, incluindo apagar a empresa e transferir propriedade. |
| `admin` | Gerir membros, ofertas, necessidades, equipa e faturação. |
| `member` | Criar e editar ofertas/necessidades da empresa. |
| `viewer` | Apenas consultar. |

> As permissões são verificadas **sempre no servidor** (ver [10 — Segurança](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas)).

---

## 7. Casos de uso principais

1. **Publicar capacidade** — uma empresa cria uma oferta com categoria e atributos específicos.
2. **Procurar capacidade** — uma empresa cria uma necessidade e vê ofertas compatíveis classificadas.
3. **Descobrir correspondências** — o sistema calcula e apresenta resultados com explicação.
4. **Contactar a empresa** — os dados de contacto da contraparte aparecem diretamente na correspondência.
5. **Gerir equipa** — convidar colegas e atribuir papéis.
6. **Administrar catálogo** — o administrador cria categorias e atributos sem alterar o código.

---

## 8. Glossário

| Termo | Definição |
|---|---|
| **Capacidade** | Recurso produtivo, logístico ou de serviço que uma empresa pode disponibilizar (produção, armazenamento, equipamento). |
| **Oferta (`offer`)** | Anúncio de capacidade **disponibilizada** por uma empresa. |
| **Necessidade (`need`)** | Anúncio de capacidade **procurada** por uma empresa. |
| **Categoria (`category`)** | Classificação de capacidade (ex.: produção CNC, armazenagem) que determina quais os atributos aplicáveis. |
| **Atributo** | Propriedade configurável de uma categoria (ex.: material, capacidade mensal, certificações). |
| **Definição de atributo** | Registo que descreve um atributo: tipo, unidade, obrigatoriedade, regras de validação. |
| **Empresa / Organização** | Entidade que publica ofertas e necessidades; fronteira de isolamento. Implementada como `organization` do Better Auth, com dados de perfil em `company_profiles`. |
| **Utilizador (`user`)** | Pessoa com conta, que pertence a uma ou mais empresas. |
| **Associação (`member`)** | Relação utilizador ↔ empresa com um papel, gerida pelo Better Auth. |
| **Procedure** | Operação tRPC tipada, com input validado por Zod e autorização no servidor. |
| **Locale** | Idioma/região da interface (`pt`, `en`), resolvido pela rota e usado em formatação e emails. |
| **i18n** | Internacionalização: separação entre texto da interface e código, com traduções em `messages/`. |
| **Matching** | Comparação entre ofertas e necessidades para encontrar compatibilidades. |
| **Candidato** | Par oferta/necessidade que passou os filtros obrigatórios. |
| **Compatibilidade** | Percentagem que representa o grau de adequação segundo as regras atuais (não é probabilidade de sucesso comercial). |
| **Cobertura** | Percentagem de atributos relevantes com dados preenchidos. |
| **Confiança** | Fiabilidade do resultado face à qualidade e completude dos dados. |
| **Explicação** | Conjunto de razões legíveis que justificam uma pontuação. |
| **Contacto protegido** | Dado de contacto partilhado apenas com empresas que tenham uma correspondência. |
| **Tenant** | Contexto de isolamento — neste projeto, a empresa/organização. |
| **RSC** | React Server Component — componente renderizado no servidor, sem JavaScript de cliente. |
| **MVP** | Primeira versão funcional end-to-end. |

---

## 9. Princípios orientadores

Os princípios do projeto (detalhe em [04 — Princípios de implementação](./04-principios-implementacao.md)):

1. Começar simples, **sem sacrificar segurança nem qualidade dos dados**.
2. Arquitetura **modular e evolutiva**.
3. **PostgreSQL** como fonte principal de verdade.
4. **Prisma** como camada de acesso a dados, com SQL explícito quando a consulta o exigir.
5. Atributos **configuráveis por categoria**.
6. **Matching determinístico** antes de IA avançada.
7. **Permissões validadas sempre no servidor**.
8. **Nunca expor contactos protegidos** antes de verificar o acesso.
9. **Evitar microserviços e infraestrutura desnecessária** na primeira versão.
10. **Automatizar** testes, migrações e verificação de tipos.
11. **Internacionalização desde o início** — sem strings hardcoded na UI.

---

## 10. Métricas de sucesso (proposta inicial)

Métricas a validar com o negócio; servem de orientação, não de compromisso.

| Dimensão | Métrica indicativa |
|---|---|
| Adoção | Empresas registadas; ofertas e necessidades publicadas |
| Utilidade | Correspondências geradas por necessidade; % com compatibilidade alta |
| Conversão | Correspondências com contacto partilhado; taxa de subscrição |
| Qualidade | % de publicações com atributos obrigatórios completos |
| Confiança | Reclamações por contacto inválido; tempo até primeiro contacto |

---

## 11. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Dados incompletos degradam o matching | Resultados fracos | Separar cobertura/confiança; pedir confirmação |
| Vazamento de contactos | Perda de confiança e valor | Autorização no servidor; nunca enviar dados antes de verificar acesso |
| Atributos rígidos não cobrem novos casos | Baixa adoção | Modelo `attribute_definitions` + `JSONB` |
| Complexidade prematura | Atraso | Monólito modular; recusar infraestrutura desnecessária |
| Isolamento entre empresas falha | Risco legal/segurança | Testes explícitos de acesso cruzado |
| Acoplamento ao Better Auth / Prisma | Migração futura difícil | Fronteiras em `src/server`; não espalhar chamadas à lib pelo código |
| Strings hardcoded dificultam i18n | Retrabalho e inconsistência | Proibir texto visível em componentes; chaves em `messages/` |
| Escolhas tecnológicas erradas cedo | Retrabalho | Decisões reversíveis marcadas em [12](./12-decisoes-abertas.md) |

---

## 12. Documentos relacionados

- [02 — Stack](./02-stack.md) · [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [08 — Matching](./08-matching.md)
- [10 — Segurança](./10-seguranca.md) · [11 — Planeamento](./11-planeamento.md)
