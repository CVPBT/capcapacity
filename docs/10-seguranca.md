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
- Emails: `src/server/platform/email.ts` regista no servidor em desenvolvimento (fornecedor transacional é decisão [D8](./12-decisoes-abertas.md#d8-envio-de-email-em-desenvolvimento)).
- `requireEmailVerification` está **desligado em dev** (ligar antes de produção).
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

---

## 6. Rate limiting

- **Better Auth** aplica limites aos fluxos de autenticação (login, recuperação, registo).
- **Mutações tRPC** têm um limite em memória (60/min por utilizador) — `src/server/platform/rate-limit.ts`.
- `match.unlock` e pesquisa terão limites próprios quando existirem.
- Resposta `TOO_MANY_REQUESTS` com indicação de retry.
- Registo de tentativas para análise, **sem** guardar credenciais.
- Sem `Redis` no MVP: armazenamento em memória conforme [D25](./12-decisoes-abertas.md#d25-armazenamento-do-rate-limiting).

**Decisão implementada (D25):** memória por processo, com **uma única instância** (D33). Limitações assumidas: com N instâncias o limite efetivo é ~N×60, os contadores reiniciam em cada deploy e não há proteção contra ataques distribuídos. O reverse proxy deve limitar por IP, sobretudo `/api/auth/*`. Antes de escalar horizontalmente, migrar para tabela PostgreSQL/Redis e testar concorrência.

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

---

## 10. Segredos e configuração

- `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e chaves de terceiros **apenas** por variáveis de ambiente.
- Validação de env com Zod no arranque (`src/env.ts`).
- `.env` só em desenvolvimento; nunca no Git.
- Segredos **distintos** por ambiente.
- Apenas variáveis `NEXT_PUBLIC_*` chegam ao cliente — e nunca para segredos.
- Em produção, `requireServerEnv()` corre no arranque (`src/instrumentation.ts`) e falha cedo se faltar `DATABASE_URL`, `BETTER_AUTH_SECRET` ou `BETTER_AUTH_URL`.
- A imagem de produção (`output: "standalone"`) não inclui `.env`, segredos nem `node_modules` de desenvolvimento. As migrações correm numa imagem `migrator` separada (`prisma migrate deploy`, nunca `db push`). Procedimento completo em [runbook](./runbook.md).

### 10.1 Cabeçalhos de segurança e CSP

Implementados em `next.config.ts` (`headers()`), com `poweredByHeader: false`:

- `Content-Security-Policy` conservadora: `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `script-src 'self' 'unsafe-inline'` (sem `'unsafe-eval'` em produção), `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `connect-src 'self'` (+ app URL; WebSockets só em dev).
- `Strict-Transport-Security` em produção (`max-age=63072000; includeSubDomains`; `preload` só depois de validar todos os subdomínios).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva.

**Débito assumido:** o Next injeta scripts/estilos inline e a app usa `cacheComponents`; `'unsafe-inline'` mantém a hidratação a funcionar. O caminho para CSP estrita é gerar nonces no `proxy.ts`, aplicar o header por pedido e aceitar renderização dinâmica; ver [runbook §9.1](./runbook.md#91-cabeçalhos-e-csp).

---

## 11. Registos, auditoria e privacidade

- Logs estruturados com `requestId`; **sem** dados sensíveis ([04 §10](./04-principios-implementacao.md#10-logging-e-observabilidade)).
- Implementado em `src/server/platform/logger.ts`: uma linha JSON por evento (`level`, `time`, `message`, contexto), com `requestId` quando disponível.
- Redação automática de chaves sensíveis (`email`, `phone`, `contactEmail`, `password`, `token`, `authorization`, `cookie`, `DATABASE_URL`, `SENTRY_DSN`, etc.) e de emails/tokens/credenciais em strings. O logger nunca recebe headers/cookies completos nem corpos de pedido.
- Erros não tratados passam por `src/instrumentation.ts` (`onRequestError`) e pela interface `src/server/platform/error-tracking.ts`; sem `SENTRY_DSN` ficam apenas no log local. Eventos enviados ao Sentry (opcional, sem SDK) são sanitizados e não incluem query strings.
- `LOG_LEVEL` controla o nível mínimo (`info` em produção). `APP_ENV`/`APP_VERSION` etiquetam eventos.
- Eventos auditáveis (proposta, tabela `audit_logs`): autenticação, alterações de permissão, desbloqueios, alterações de dados de empresa.
- Retenção de logs definida antes de produção (proposta: 30 dias para logs de aplicação; definir no fornecedor).

---

## 12. Dependências e *supply chain*

- Minimizar dependências; preferir bibliotecas maduras e mantidas.
- Fixar versões (lockfile) e atualizar de forma controlada.
- Auditoria de vulnerabilidades no CI: `pnpm audit --prod --audit-level=high` (passo informativo; triagem registada no runbook §9.3).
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
- [x] Rate limiting ativo em mutações (memória, uma instância; limitação documentada em D25).
- [ ] Respostas não revelam existência de emails/recursos.
- [ ] Testes de isolamento entre organizações existem e passam.
- [x] Sem segredos no repositório; `.env.example` sem valores reais.
- [x] Logs estruturados sem contactos/tokens; redação testada.
- [x] Cabeçalhos de segurança (CSP/HSTS/nosniff/frame-ancestors/permissions) e `x-powered-by` desativado.
- [x] Imagem de produção sem segredos/devDependencies; migrações por `migrate deploy`.
- [ ] Mensagens de erro e emails localizados sem revelar dados sensíveis.

---

## 15. Documentos relacionados

- [03 — Arquitetura](./03-arquitetura.md) · [04 — Princípios de implementação](./04-principios-implementacao.md)
- [05 — Funcionalidades](./05-funcionalidades.md) · [07 — API](./07-api.md) · [08 — Matching](./08-matching.md)
- [11 — Planeamento](./11-planeamento.md) · [12 — Decisões abertas](./12-decisoes-abertas.md)
