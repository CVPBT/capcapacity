# Contribuir para a CapCapacity

Obrigado pelo interesse em contribuir. Este documento descreve o fluxo de
trabalho, as convenções e os critérios de qualidade do repositório.

> Antes de começares, lê [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md)
> e [`docs/04-principios-implementacao.md`](./docs/04-principios-implementacao.md).

## 1. Preparar o ambiente

```bash
corepack enable
pnpm install
cp .env.example .env
openssl rand -base64 32   # cola o resultado em BETTER_AUTH_SECRET
docker compose up -d db
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

O guia completo, incluindo os perfis de base de dados (local, Postgres direto e
Supabase), está em [`docs/00-primeiros-passos.md`](./docs/00-primeiros-passos.md).

## 2. Antes de abrir um PR

1. **Discute primeiro.** Para alterações de comportamento, abre uma issue ou
   comenta no plano existente antes de investir numa implementação grande.
2. **Cria uma branch curta.** Usa `feat/...`, `fix/...`, `docs/...` ou
   `chore/...` a partir de `main`.
3. **Mantém o PR pequeno.** Um PR deve resolver um problema ou entregar uma
   funcionalidade coesa. Refatorações grandes devem ser separadas.
4. **Liga a issue.** Usa `Closes #123` ou `Refs #123` na descrição do PR.

## 3. Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(matching): explicar o fator de região
fix(auth): repor a sessão após verificação de email
docs(readme): atualizar o quickstart
chore(deps): atualizar dependências de desenvolvimento
```

- Mensagem no imperativo e em português ou inglês, consistente com o histórico.
- Um commit por unidade lógica; evita commits de “wip” no PR final.
- Não incluas segredos, `.env`, ficheiros gerados ou artefactos de build.

## 4. Qualidade

Antes de pedir revisão, corre:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

Para alterações maiores ou que toquem em base de dados, corre também:

```bash
pnpm test:integration
pnpm test:e2e
pnpm verify          # lint + tipos + testes unitários + build
```

O CI replica estes gates. Um PR só é elegível para merge quando o CI estiver
verde e a revisão aprovada.

## 5. Base de dados e migrações

- O schema vive em [`prisma/schema.prisma`](./prisma/schema.prisma).
- Em desenvolvimento: `pnpm db:migrate --name <nome>` (Prisma cria a migração).
- **Nunca edites migrações já aplicadas.** Cria uma nova migração.
- Em produção: `pnpm db:deploy` — nunca `db push`.
- Alterações de dados destrutivas exigem plano de rollback e nota no PR.
- Consulta [`docs/06-modelo-de-dados.md`](./docs/06-modelo-de-dados.md) antes de
  alterar relações, índices ou enums.

## 6. Código

- TypeScript strict; sem `any` novo sem justificação.
- A autorização é sempre verificada no servidor, no módulo de domínio.
- Acesso a dados passa por Prisma; SQL explícito só quando necessário.
- Validação de input com Zod nas procedures tRPC.
- Nenhuma string visível ao utilizador fora de `messages/pt.json` e
  `messages/en.json`.
- Componentes interativos devem funcionar por teclado e ter estados de foco,
  erro e carregamento.
- Não introduzas dependências novas sem justificar no PR (peso, manutenção,
  licença).

## 7. Documentação

- Uma alteração de comportamento deve atualizar o documento relevante em
  [`docs/`](./docs/README.md) no mesmo PR.
- Decisões estruturais novas devem ser registadas como ADR em
  [`docs/adr/`](./docs/adr/).
- Mantém os links relativos e os comandos do README a funcionar.

## 8. Revisão

- A `main` está protegida: é necessário PR e aprovação.
- O `CODEOWNERS` define quem tem de revisar.
- Resolve todos os comentários antes do merge.
- O merge é feito por squash ou merge commit, conforme o histórico do PR.

## 9. Licença das contribuições

Ao contribuir, confirmas que tens o direito de submeter o código e que este fica
abrangido pela [licença proprietária](./LICENSE) do projeto. Não submetas código
de terceiros sem autorização e sem atualizar
[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
