# 10 — Segurança

> Autenticação, sessões, autorização, isolamento entre empresas e proteção de dados. Documento **não negociável** (precedência alta).

---

## 1. Modelo de ameaças (resumo)

| Ameaça | Mitigação principal |
|---|---|
| Acesso a dados de outra empresa | Autorização nas procedures + filtro por `organizationId` + testes de isolamento |
| Roubo de sessão | Cookies `HttpOnly`/`Secure`/`SameSite`, expiração e revogação (Better Auth) |
| Força bruta de credenciais | Hashing gerido pelo Better Auth, rate limiting, respostas genéricas |
| Acesso a contactos sem pagamento | Verificação de autorização antes de devolver qualquer contacto |
| CSRF | Verificação de `Origin` no handler tRPC + `SameSite` + proteções do Better Auth |
| Escalada de privilégios | Papéis verificados no servidor; nunca no cliente |
| Vazamento de segredos | Variáveis de ambiente, `.gitignore`, sem segredos em logs |
| Enumeração de emails | Respostas genéricas em registo/recuperação |
| Dependência comprometida | Dependências mínimas, versões fixas, auditoria |

---

## 2. Autenticação (Better Auth)

Funcionalidades suportadas (ver [05 §3](./05-funcionalidades.md#3-auth--contas-e-autenticação)):

- Registo de utilizadores.
- Login e logout.
- Verificação de email.
- Recuperação de palavra-passe.
- Gestão de sessões.
- Autorização baseada em papéis.
- Gestão de membros de empresas (plugin de organizações).

**Porquê delegar:** evita implementar criptografia, tokens e fluxos sensíveis de raiz. O Better Auth é a única fonte de identidade e sessão.

**Configuração:**

- Handler em `src/app/api/auth/[...all]/route.ts`.
- Cliente em `src/lib/auth-client.ts`.
- Configuração em `src/server/auth/` com o adaptador Prisma.
- Segredo em `BETTER_AUTH_SECRET` por ambiente.
- Emails de verificação/recuperação/convite renderizados no **locale do destinatário** (`user.locale`).

**Implementação atual (Fase 3):**

- Rota: `src/app/api/auth/[...all]/route.ts` (`toNextJsHandler`).
- Cliente: `src/lib/auth-client.ts` (`inferAdditionalFields` + `organizationClient`).
- Sessão: `src/server/auth/session.ts` (`getSession`, `requireSession`).
- Emails: `src/server/platform/email/` — provider `console` em dev/test (regista a ligação) e `resend` em produção (HTTP `fetch`, sem SDK). Timeout de 5 s, uma repetição com backoff para falhas transitórias. Em produção, os logs não incluem destinatário, segredo nem token.
- Templates localizados em `pt`/`en` para verificação, recuperação e convite; o locale vem de `user.locale` (ou, no convite, da conta convidada, com fallback para quem convida e depois `pt`).
- `requireEmailVerification` é ligado por omissão em produção e desligado em dev/test; `REQUIRE_EMAIL_VERIFICATION=true|false` sobrepõe-se. O login mostra uma mensagem clara e permite reenviar a confirmação sem revelar se o email existe.
- `trustedOrigins` inclui as portas locais (`3000`–`3002`) fora de produção.

---

## 3. Sessões

- Sessões **em base de dados** (`session`), geridas pelo Better Auth.
- Cookie com:

| Atributo | Valor |
|---|---|
| `HttpOnly` | Sempre |
| `Secure` | Em produção (`NODE_ENV=production` / HTTPS) |
| `SameSite` | `Lax` por defeito, ajustado ao fluxo |
| `Path` | `/` |
| Expiração | Definida pelo Better Auth e aplicada no servidor |

- **Revogação:** logout invalida a sessão; alterações de palavra-passe podem revogar sessões.
- **Organização ativa:** `activeOrganizationId` vive na sessão; o servidor valida sempre a associação.
- **UI de sessões:** listar/revogar é `Pós-MVP` ([F-AUTH-05](./05-funcionalidades.md#f-auth-05--sessões-ativas-ui--pós-mvp)).

---

## 4. Palavras-passe e hashing

- O hashing é **gerido pelo Better Auth** com um algoritmo seguro por omissão (scrypt).
- **Nunca** implementar hashing manualmente nem guardar palavras-passe em claro.
- Se houver requisito de conformidade para `Argon2id`, configurar um *hasher* customizado no Better Auth — decisão registada em [12](./12-decisoes-abertas.md).
- Mensagens de erro genéricas que não revelam a causa exata da falha.

---

## 5. Tokens (verificação de email e recuperação)

- Geridos pelo Better Auth e armazenados na tabela `verification`.
- **Aleatórios**, **temporários** e de **uso único**.
- Expiração curta; invalidados após uso.
- Resposta sempre genérica (não revela se o email existe).
- Em produção, os links com token nunca são registados; em desenvolvimento o provider `console` imprime-os para facilitar o teste local.

---

## 6. Rate limiting

- **Better Auth** aplica limites aos fluxos de autenticação (login, recuperação, registo).
- **Mutações tRPC** têm um limite em memória (60/min por utilizador) — `src/server/platform/rate-limit.ts`.
- `match.unlock` e pesquisa terão limites próprios quando existirem.
- Resposta `TOO_MANY_REQUESTS` com indicação de retry.
- Registo de tentativas para análise, **sem** guardar credenciais.
- Sem `Redis` no MVP: usar armazenamento em memória/BD conforme [D25](./12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting).

---

## 7. CSRF

- O handler tRPC valida o cabeçalho `Origin` contra a origem da aplicação em pedidos de escrita.
- Cookies com `SameSite=Lax`.
- Rotas do Better Auth já incluem as suas proteções.
- Verificação no servidor em todas as mutações; nunca só na UI.

**Implementado:** `src/lib/auth/origins.ts` (origens partilhadas com o Better Auth) e verificação em `src/app/api/trpc/[trpc]/route.ts` — pedidos não-GET com `Origin` externo ou `sec-fetch-site: cross-site` recebem `403`.

---

## 8. Autorização e isolamento entre empresas

**Fluxo de verificação (todas as procedures de organização):**

```text
sessão válida?
  → organização ativa existe?
    → utilizador é membro?
      → papel suficiente para a ação?
        → o recurso pertence à organização?
          → permitir; caso contrário negar
```

**Regras:**

- Implementado no `organizationProcedure` + helpers de papel (`requireRole`).
- **Não confiar** em IDs, permissões ou preços enviados pelo cliente.
- Toda a query sensível é **filtrada por `organizationId`** no repositório.
- Devolver `NOT_FOUND` (em vez de `FORBIDDEN`) quando revelar existência seria um vazamento.
- **Testes explícitos** de tentativa de acesso a dados de outra empresa ([04 §11](./04-principios-implementacao.md#11-testes)).

**Gate otimista (proxy):** o `src/proxy.ts` redireciona para o login quando não existe cookie de sessão nas rotas da área `(app)` (`getSessionCookie`). Isto melhora a experiência mas **não substitui** a validação da sessão/autorização no servidor — cada página e ação valida sempre.

Papéis: `owner`, `admin`, `member`, `viewer` ([01 §6](./01-visao-geral.md#6-atores-e-papéis)).

---

## 9. Exposição de dados protegidos e contactos

> **Regra crítica:** não enviar contactos protegidos ao cliente antes de confirmar que o utilizador tem autorização para os consultar.

- Contactos protegidos **não** vivem em `attributes` ([06 §6.2](./06-modelo-de-dados.md#62-regras)).
- O direito de acesso é registado em `matchAccess` ([06 §5.2](./06-modelo-de-dados.md#52-match_access)).
- A procedure `match.unlockContact` só devolve contactos **após** verificar: sessão, organização, papel, plano/quota e existência de acesso.
- `match.contact` só devolve o contacto com um acesso válido; `match.contactQuota` expõe a quota mensal.
- Usar `select` explícito no Prisma para **não** trazer contactos em queries genéricas.
- Ocultar botões na interface **não é** autorização — é apenas conveniência.
- O desbloqueio é **idempotente** ([07 §8](./07-api.md#8-exemplo-desbloquear-contacto)).
- Desbloqueios são registados em `match_access` (auditoria) — ver §11.

### 9.1 Projeção pública da descoberta (D30)

O mercado, os detalhes e o perfil de empresa são públicos **só de leitura**. A autorização não desaparece: muda de “exigir sessão” para “projetar apenas campos públicos e só `ACTIVE`”.

- Procedures públicas: `offer.listPublic`, `offer.byId`, `need.listPublic`, `need.byId`, `company.bySlug`, `search.listings` (e `category.*`).
- Todas filtram `status = 'ACTIVE'`; `DRAFT`, `PAUSED` e `ARCHIVED` não aparecem no mercado, na pesquisa nem no sitemap.
- O `select` do Prisma é explícito: id, título, descrição, atributos, categoria, nome/slug da organização e localização do perfil. **Nunca** `metadata`, email, telefone, NIF ou notas internas.
- A pesquisa pública é cross-tenant por desenho; a projeção é o controlo. O `organizationId` só é obrigatório em queries privadas/matching.
- Teste de regressão: `src/server/modules/search/search.integration.test.ts` cria uma organização com contactos em `metadata`, chama as procedures públicas sem sessão e verifica que o payload não contém email, telefone, nome de contacto nem a chave `metadata`.
- “Para ti” e o desbloqueio de contacto continuam a exigir sessão, organização ativa e `MatchAccess`.

---

## 10. Segredos e configuração

- `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_API_KEY` e restantes chaves de terceiros **apenas** por variáveis de ambiente.
- Validação de env com Zod no arranque (`src/env.ts`).
- `.env` só em desenvolvimento; nunca no Git.
- Segredos **distintos** por ambiente.
- Apenas variáveis `NEXT_PUBLIC_*` chegam ao cliente — e nunca para segredos.

---

## 11. Registos, auditoria e privacidade

- Logs estruturados com `requestId`; **sem** dados sensíveis ([04 §10](./04-principios-implementacao.md#10-logging-e-observabilidade)).
- Eventos auditáveis (proposta, tabela `audit_logs`): autenticação, alterações de permissão, desbloqueios, alterações de dados de empresa.
- Retenção de logs definida antes de produção.

---

## 12. Dependências e *supply chain*

- Minimizar dependências; preferir bibliotecas maduras e mantidas.
- Fixar versões (lockfile) e atualizar de forma controlada.
- Auditoria de vulnerabilidades no CI (proposta).
- Revisar permissões de pacotes e scripts de instalação.

---

## 13. RGPD e requisitos legais (nota inicial)

- Definir finalidade e base legal para dados de contacto.
- Minimização: recolher apenas o necessário.
- Direito de acesso/eliminação: prever mecanismo de exportação/eliminação de conta.
- Páginas legais (privacidade, termos) publicadas antes de uso real e **localizadas** ([09 §10](./09-frontend.md#10-i18n-e-formatação)).
- **Nota:** isto é um esboço técnico, não aconselhamento jurídico; revisão legal formal é necessária antes de produção ([11 — Fase 7](./11-planeamento.md#fase-7--preparação-para-produção)).

---

## 14. Checklist de segurança

- [ ] Todas as procedures de organização exigem sessão e associação.
- [ ] Todas as queries sensíveis filtram por `organizationId`.
- [x] Contactos protegidos só saem após verificação de acesso.
- [ ] Cookies `HttpOnly`; `Secure` em produção; `SameSite` definido.
- [ ] Hashing e tokens delegados no Better Auth (sem implementação caseira).
- [ ] Verificação de `Origin` nas mutações tRPC.
- [ ] Rate limiting ativo em autenticação e procedures sensíveis.
- [ ] Respostas não revelam existência de emails/recursos.
- [ ] Testes de isolamento entre organizações existem e passam.
- [ ] Sem segredos no repositório; `.env.example` sem valores reais.
- [ ] Mensagens de erro e emails localizados sem revelar dados sensíveis.
- [ ] Logs sem dados sensíveis.

---

## 15. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [07 — API](./07-api.md) · [08 — Matching](./08-matching.md)
- [11 — Planeamento](./11-planeamento.md) · [12 — Decisões abertas](./12-decisoes-abertas.md)
