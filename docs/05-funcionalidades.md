# 05 — Funcionalidades Principais

> Catálogo de funcionalidades (*main features*), priorizado e rastreável. Serve de base ao [planeamento](./11-planeamento.md) e ao [modelo de dados](./06-modelo-de-dados.md).

---

## 1. Como ler

- **ID:** identificador estável da funcionalidade (usado no planeamento e em testes).
- **Prioridade:** `MVP` (primeira versão), `Pós-MVP`, `Futuro`.
- **Ator:** quem usa.
- Cada funcionalidade aponta para os documentos onde está detalhada.

**Épicos:** `AUTH` contas · `TEAM` empresas/equipas · `CAT` categorias/atributos · `OFF` ofertas · `NEED` necessidades · `DISC` descoberta · `MATCH` matching · `BILL` monetização · `NOTIF` notificações · `ADMIN` administração · `AI` assistência com IA · `I18N` internacionalização.

> **Nota de stack:** autenticação, sessões, verificação de email, recuperação de palavra-passe e organizações/convites são fornecidos pelo **Better Auth**. As funcionalidades abaixo descrevem o **comportamento do produto**, não a implementação interna da biblioteca.

---

## 2. Resumo do âmbito

| Épico | MVP | Pós-MVP | Futuro |
|---|---|---|---|
| AUTH | Registo, login/logout, verificação de email, recuperação | Sessões ativas (UI) | 2FA, SSO |
| TEAM | Empresa, convites, papéis | Múltiplas empresas por utilizador | — |
| CAT | Categorias + definições de atributos | Editor de categorias na UI | — |
| OFF | CRUD, atributos JSONB, estados | Duplicação, templates | — |
| NEED | CRUD, atributos JSONB, estados | — | — |
| DISC | Listagem e filtros básicos | Pesquisa avançada | Pesquisa semântica |
| MATCH | Candidatos, pontuação, explicação | Comparação, ajuste de pesos | — |
| BILL | Limites gratuitos, desbloqueio de contacto | Subscrições, pagamentos | Faturação empresarial |
| NOTIF | Emails essenciais | Preferências, alertas | Push/chat |
| ADMIN | Gestão de catálogo | Moderação, suporte e métricas | — |
| AI | — | Extração de atributos | Serviço dedicado |
| I18N | Interface `pt`/`en`, emails localizados | Catálogo traduzido | Mais locales |

---

## 3. AUTH — Contas e autenticação

### F-AUTH-01 · Registo de utilizador · `MVP`
- **Ator:** visitante.
- **Descrição:** criar conta com email e palavra-passe.
- **Requisitos:** validação Zod; `authClient.signUp.email`; envio de verificação; não revelar existência de email.
- **Aceitação:** conta criada; sessão iniciada; email de verificação enviado (ou registado em dev).
- **Detalhe:** [10 — Segurança §2–§4](./10-seguranca.md).

### F-AUTH-02 · Login / logout · `MVP`
- **Descrição:** autenticar e terminar sessão com cookie seguro gerido pelo Better Auth.
- **Aceitação:** cookie `HttpOnly`/`SameSite`; sessão invalidada no logout.

### F-AUTH-03 · Verificação de email · `MVP`
- **Descrição:** confirmar posse do email via token gerido pelo Better Auth.
- **Requisitos:** email localizado; reenvio a partir do login e da conta; enforcement por `REQUIRE_EMAIL_VERIFICATION` (ligado por omissão em produção, desligado em dev).

### F-AUTH-04 · Recuperação de palavra-passe · `MVP`
- **Descrição:** pedir redefinição e definir nova palavra-passe.
- **Requisitos:** fluxo do Better Auth; resposta genérica; rate limiting.

### F-AUTH-05 · Sessões ativas (UI) · `Pós-MVP`
- **Descrição:** listar e revogar sessões abertas na área de conta.

### F-AUTH-06 · Autenticação de dois fatores · `Futuro`
- **Descrição:** plugin de 2FA do Better Auth.

---

## 4. TEAM — Empresas e equipas

### F-TEAM-01 · Criar empresa · `MVP`
- **Descrição:** criar a organização (empresa), gerar `slug`, tornar o criador `owner` e garantir o perfil de domínio.
- **Requisitos:** `authClient.organization.create` + criação idempotente do perfil (`company_profiles`) por hook/wrapper no servidor.
- **Aceitação:** organização criada; membro `owner`; perfil garantido; onboarding concluído.

### F-TEAM-02 · Perfil da empresa · `MVP`
- **Descrição:** editar nome, descrição e dados públicos.
- **Requisitos:** nome/slug na organização; descrição e restantes campos em `company_profiles`.

### F-TEAM-03 · Convidar e gerir membros · `MVP`
- **Descrição:** convidar utilizadores, atribuir/altear papéis, remover membros.
- **Requisitos:** plugin de organizações; apenas `owner`/`admin`; não permitir remover o último `owner`.

### F-TEAM-04 · Papéis e permissões · `MVP`
- **Descrição:** quatro papéis (`owner`, `admin`, `member`, `viewer`) configurados no *access control*.
- **Aceitação:** permissões verificadas no servidor em todas as procedures.
- **Detalhe:** [10 §8](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas).

### F-TEAM-05 · Múltiplas empresas por utilizador · `Pós-MVP`
- **Descrição:** alternar entre organizações; a organização ativa vive na sessão do Better Auth.

> **Restrição atual:** por agora, cada utilizador só pode ter **uma empresa** — bloqueado no servidor ao criar uma segunda e ao aceitar convites quando já pertence a uma.

---

## 5. CAT — Categorias e atributos

### F-CAT-01 · Categorias de capacidade · `MVP`
- **Descrição:** lista de categorias (ex.: produção CNC, armazenagem, equipamento).
- **Aceitação:** categorias com `slug` único e descrição.

### F-CAT-02 · Definições de atributos por categoria · `MVP`
- **Descrição:** cada categoria define atributos com `key`, `dataType`, `unit`, `isRequired`, `isFilterable`, `validationRules`.
- **Aceitação:** adicionar categoria/atributo **sem alterar o código**.

### F-CAT-03 · Editor de categorias na interface · `MVP`
- **Descrição:** administradores da plataforma criam/editam categorias e atributos pela UI em `/admin/categories`, sem deploy.
- **Implementado:** Sprint 4 (allowlist `ADMIN_EMAILS`). Slug e chave normalizados; duplicados rejeitados; categorias com publicações não podem ser eliminadas.

---

## 6. OFF — Ofertas

### F-OFF-01 · Criar oferta · `MVP`
- **Descrição:** publicar capacidade disponível com categoria, título, descrição e atributos.
- **Requisitos:** validar atributos obrigatórios da categoria; guardar em `JSONB`.
- **Implementado:** Sprint 6. O ponto de entrada é `/company/publish` (“Tenho capacidade disponível”); as rotas `/company/offers/new` continuam a funcionar. O formulário mostra a quota usada (“2/3 publicações”) e, quando está cheia, uma CTA para arquivar.

### F-OFF-02 · Editar / arquivar oferta · `MVP`
- **Descrição:** atualizar dados e mudar estado (`DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED`).
- **Implementado:** Sprint 6. O estado inclui “Em pausa”; arquivar exige confirmação com o nome da publicação e a consequência (sai do mercado e liberta quota). Publicações `ARCHIVED` ficam em leitura, sem editar nem arquivar.

### F-OFF-03 · Página pública da oferta · `MVP`
- **Descrição:** vista pública com dados não protegidos.

### F-OFF-04 · Formulário dinâmico por categoria · `MVP`
- **Descrição:** campos gerados a partir de `attributeDefinitions` (Client Component).
- **Detalhe:** [09 §9](./09-frontend.md#9-formulários-dinâmicos).

### F-OFF-05 · Duplicar / modelos de oferta · `Pós-MVP`

### F-OFF-06 · Limites diferenciados por plano · `Pós-MVP`
- **Descrição:** limites por escalão de subscrição, além do limite gratuito global (F-BILL-01).

---

## 7. NEED — Necessidades

### F-NEED-01 · Criar necessidade · `MVP`
- **Descrição:** publicar uma necessidade com categoria, título, descrição e atributos.
- **Implementado:** Sprint 6. Ponto de entrada em `/company/publish` (“Preciso de capacidade”); quota visível e CTA para arquivar quando o limite gratuito está cheio.
### F-NEED-02 · Editar / arquivar necessidade · `MVP`
- **Descrição:** atualizar dados, pausar e arquivar com confirmação; `ARCHIVED` fica em leitura.
### F-NEED-03 · Formulário dinâmico por categoria · `MVP`
- **Descrição:** campos gerados a partir de `attributeDefinitions`, com validação acessível e confirmação ao mudar de categoria.
### F-NEED-04 · Requisitos obrigatórios explícitos · `MVP`
- **Descrição:** marcar quais atributos são **requisitos** (filtro duro) vs. **preferências**.
- **Detalhe:** [08 §3](./08-matching.md#3-etapa-1--filtros-obrigatórios).

---

## 8. DISC — Descoberta e pesquisa

### F-DISC-01 · Listagem pública de ofertas/empresas · `MVP`
- **Descrição:** mercado, detalhe de oferta/necessidade e perfil de empresa acessíveis **sem sessão, só de leitura** (D30). Apenas publicações `ACTIVE`; contactos e a área de correspondências (`/matches`) exigem sessão.
- **Detalhe:** [09 §3](./09-frontend.md#3-mapa-de-páginas) e [10 §9](./10-seguranca.md#9-exposição-de-dados-protegidos-e-contactos).
### F-DISC-02 · Filtros básicos · `MVP`
- **Descrição:** categoria filtrável no servidor, localização e atributos filtráveis sobre os resultados carregados; paginação por cursor com “carregar mais”.
### F-DISC-03 · Pesquisa lexical no servidor · `MVP`
- **Descrição:** pesquisa sobre todo o catálogo `ACTIVE` com FTS pt-PT, `unaccent`, `pg_trgm`, sinónimos por categoria, ranking e paginação (`search.listings`). Implementa a Fase 0 de [17](./17-pesquisa-vector-search.md#15-rollout-faseado).
### F-DISC-04 · Pesquisa semântica · `Futuro`
- **Descrição:** embeddings + `pgvector` (Fase 1, condicional à avaliação; ver [17](./17-pesquisa-vector-search.md#15-rollout-faseado)).

### F-DISC-05 · Correspondências dedicadas · `MVP`
- **Descrição:** `/matches` é a área autenticada de correspondências. O mercado público tem apenas Ofertas e Necessidades; `?tab=forYou` redireciona para `/matches` (sessão) ou sign-in. Deep links `?listing=offer:{id}`, `?listing=need:{id}` e `?company={slug}` filtram a lista, mostram um chip de filtro ativo e podem ser limpos.
- **Detalhe:** [09 §3.1](./09-frontend.md#31-descoberta-pública-e-pesquisa-d30-implementado) e [07 §6.5](./07-api.md#65-matching-e-acesso).

---

## 9. MATCH — Correspondências

### F-MATCH-01 · Seleção de candidatos · `MVP`
- **Descrição:** aplicar filtros obrigatórios (categoria, capacidade, localização, certificações).
- **Detalhe:** [08 §3](./08-matching.md#3-etapa-1--filtros-obrigatórios).

### F-MATCH-02 · Pontuação de compatibilidade · `MVP`
- **Descrição:** cálculo ponderado por categoria dos fatores relevantes.
- **Detalhe:** [08 §4–§5](./08-matching.md).

### F-MATCH-03 · Cobertura e confiança separadas · `MVP`
- **Descrição:** distinguir compatibilidade de completude dos dados.
- **Detalhe:** [08 §6](./08-matching.md#6-compatibilidade-cobertura-e-confiança).

### F-MATCH-04 · Explicação do resultado · `MVP`
- **Descrição:** razões concretas (materiais, capacidade, certificações, localização, dados em falta).
- **Detalhe:** [08 §5](./08-matching.md#5-etapa-3--explicação).

### F-MATCH-05 · Tratamento de dados incompletos · `MVP`
- **Descrição:** atributo em falta = **desconhecido**, não incompatível; pedir confirmação quando ambíguo.
- **Detalhe:** [08 §7](./08-matching.md#7-tratamento-de-dados-incompletos-detalhe).

### F-MATCH-06 · Comparação de compatibilidade · `Pós-MVP`
- **Descrição:** comparar várias correspondências lado a lado (Client Component).

### F-MATCH-07 · Ajuste de pesos · `Pós-MVP`
- **Descrição:** o utilizador ajusta a importância relativa de fatores.

---

## 10. BILL — Monetização

### F-BILL-01 · Limites da versão gratuita · `MVP`
- **Descrição:** perfil, publicações limitadas, resultados e explicação limitada.
- **Implementado:** Sprint 6. O limite (`FREE_PLAN_LIMITS.listingsPerKind`) aparece como “2/3 publicações” nas listas, no ponto de entrada e no formulário; arquivar liberta quota. A verificação autoritativa continua no servidor.
- **Detalhe:** [08 §10](./08-matching.md#10-acesso-e-monetização).

### F-BILL-02 · Desbloqueio de contactos · `MVP`
- **Descrição:** conceder acesso a contactos protegidos, registando o desbloqueio.
- **Requisito crítico:** verificar autorização no servidor antes de enviar qualquer contacto.
- **Detalhe:** [10 §9](./10-seguranca.md#9-exposição-de-dados-protegidos-e-contactos).

### F-BILL-03 · Subscrições · `Pós-MVP`
### F-BILL-04 · Integração de pagamentos · `Pós-MVP`
- **Descrição:** fornecedor a decidir ([12](./12-decisoes-abertas.md)); eventos de pagamento tratados de forma idempotente e verificada.

### F-BILL-05 · Faturação empresarial · `Futuro`

---

## 11. NOTIF — Notificações

### F-NOTIF-01 · Emails essenciais · `MVP`
- **Descrição:** verificação de email, recuperação de palavra-passe, convite de membro (Better Auth + abstração de email), **no locale do destinatário**.
- **Requisitos:** provider `console` em dev/test e `resend` via HTTP em produção; sem SDK; falhas do fornecedor não bloqueiam o fluxo de autenticação.

### F-NOTIF-02 · Preferências e alertas · `Pós-MVP`
- **Descrição:** alertas de novas correspondências.

### F-NOTIF-03 · Notificações interativas / chat · `Futuro`

---

## 12. ADMIN — Administração

### F-ADMIN-01 · Gestão de catálogo · `MVP`
- **Descrição:** criar/editar categorias e definições de atributos. O seed continua a existir para o catálogo inicial; a UI em `/admin/categories` (F-CAT-03) permite operar sem deploy.
- **Implementado:** Sprint 4. Visão geral em `/admin` com empresas, publicações, correspondências e desbloqueios.

### F-ADMIN-02 · Moderação · `MVP`
- **Descrição:** rever ofertas/necessidades e arquivá-las com motivo obrigatório. A ação remove a publicação do mercado e fica registada numa auditoria imutável (`ModerationAction`: administrador, data, entidade, motivo).
- **Implementado:** Sprint 4. Arquivar é idempotente; não há reposição automática nesta versão. Empresas reportadas e reposição ficam para pós-MVP (F-ADMIN-03).

### F-ADMIN-03 · Tabelas administrativas complexas · `Pós-MVP`
- **Detalhe:** [09 §3](./09-frontend.md#3-mapa-de-páginas).

---

## 13. AI — Assistência com IA

> Todas as funcionalidades de IA são `Pós-MVP`/`Futuro` e **nunca** substituem a validação determinística. Dados extraídos por IA são confirmados pelo utilizador.

### F-AI-01 · Extrair atributos de descrições · `Pós-MVP`
### F-AI-02 · Sugerir categorias · `Pós-MVP`
### F-AI-03 · Identificar campos em falta · `Pós-MVP`
### F-AI-04 · Validar / normalizar valores · `Pós-MVP`
### F-AI-05 · Assistência durante o preenchimento · `Pós-MVP`
### F-AI-06 · Pesquisa semântica com embeddings · `Futuro`

---

## 14. I18N — Internacionalização

### F-I18N-01 · Interface multilingue · `MVP`
- **Descrição:** UI em `pt` (default) e `en`, com rotas `/[locale]` e formatação de datas/números/moeda por locale.
- **Requisitos:** `next-intl`; nenhuma string hardcoded; `lang` correto no `<html>`.
- **Detalhe:** [09 §10](./09-frontend.md#10-i18n-e-formatação).

### F-I18N-02 · Emails localizados · `MVP`
- **Descrição:** emails de autenticação, recuperação e convites renderizados no locale do destinatário.
- **Requisitos:** locale guardado em `user.locale`; no convite, consulta da conta convidada por email e fallback para o locale de quem convida e depois `pt` ([06 §4.1](./06-modelo-de-dados.md#41-better-auth-gerido-pela-biblioteca)).

### F-I18N-03 · Catálogo traduzido · `Pós-MVP`
- **Descrição:** nome e descrição de categorias/atributos por locale.
- **Requisitos:** campo `translations` (JSONB) com fallback para o locale por omissão ([06 §6.4](./06-modelo-de-dados.md#64-i18n-e-conteúdo)).

### F-I18N-04 · Conteúdo gerado por utilizadores · `Futuro`
- **Descrição:** tradução (manual ou assistida por IA) de descrições de ofertas/necessidades.

---

## 15. Matriz funcionalidade → documentos

| Funcionalidade | Detalhe em |
|---|---|
| AUTH (todas) | [10 — Segurança](./10-seguranca.md) |
| TEAM (organizações) | [06 §4](./06-modelo-de-dados.md#4-modelo-de-dados) · [10 §8](./10-seguranca.md#8-autorização-e-isolamento-entre-empresas) |
| OFF/NEED atributos | [06 §6](./06-modelo-de-dados.md#6-jsonb-e-atributos) · [09 §9](./09-frontend.md#9-formulários-dinâmicos) |
| MATCH (todas) | [08 — Matching](./08-matching.md) |
| BILL desbloqueio | [10 §9](./10-seguranca.md#9-exposição-de-dados-protegidos-e-contactos) |
| ADMIN | [06](./06-modelo-de-dados.md) · [07](./07-api.md) |
| I18N | [09 §10](./09-frontend.md#10-i18n-e-formatação) · [06 §6.4](./06-modelo-de-dados.md#64-i18n-e-conteúdo) |

---

## 16. Documentos relacionados

- [06 — Modelo de dados](./06-modelo-de-dados.md) · [07 — API](./07-api.md) · [08 — Matching](./08-matching.md)
- [09 — Frontend](./09-frontend.md) · [10 — Segurança](./10-seguranca.md) · [11 — Planeamento](./11-planeamento.md)
