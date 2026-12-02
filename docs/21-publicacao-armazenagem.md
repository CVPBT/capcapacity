# 21 — Piloto de publicação: Armazenagem

> Slice vertical para melhorar a publicação numa única categoria antes de replicar por configuração. Não é um form builder genérico.

## Objetivo

Tornar a publicação de **Armazenagem** mais guiada, tipada e específica da categoria:

- opções em selects em vez de texto livre;
- campos condicionais (temperatura só quando controlada);
- agrupamento essencial → capacidade → condições → comercial;
- labels distintos para offer e need;
- preview do card antes de publicar;
- ações explícitas (rascunho / publicar);
- sem quebrar as outras categorias.

## Fora de âmbito nesta slice

- Fotos/anexos, preço, localização por publicação, expiração.
- Autosave, duplicar, templates, importação CSV.
- Filtragem/matching com unidades normalizadas. `availableArea` continua a ser a chave numérica; `capacityUnit` clarifica a unidade. A semântica unit-aware fica para a slice seguinte.
- Alterações ao schema de `Offer`/`Need` além de `AttributeDefinition`.

## Contrato de dados

### `AttributeDefinition` (novas colunas, todas nullable/default)

| Campo | Tipo | Notas |
|---|---|---|
| `group` | `String?` | ex.: `essencial`, `capacidade`, `condicoes`, `comercial` |
| `helpText` | `String?` | ajuda curta por baixo do campo |
| `placeholder` | `String?` | placeholder do input |
| `sortOrder` | `Int @default(0)` | ordem dentro da categoria |
| `showWhen` | `Json? @db.JsonB` | `{ "key": "...", "equals": <valor ou array> }` |
| `offerLabel` | `String?` | label específico de oferta; fallback `name` |
| `needLabel` | `String?` | label específico de necessidade; fallback `name` |

Helper partilhado (já existe): `src/lib/listing-attributes.ts` — `isAttributeVisible`, `attributeOptions`, `attributeLabel`, `sortAttributeDefinitions`, `parseShowWhen`.

### Atributos de Armazenagem

Substituir/atualizar as definições da categoria `armazenagem` (slug) para:

| key | tipo | obrigatório | grupo | sort | unit | options / condição | offerLabel | needLabel |
|---|---|---|---|---|---|---|---|---|
| `storageType` | STRING | sim | essencial | 10 | | Armazém seco, Temperatura controlada, Paletes, Contentores, Outdoor | Tipo de armazenagem | Tipo de armazenagem |
| `availableArea` | NUMBER | sim | capacidade | 20 | | | Capacidade disponível | Capacidade necessária |
| `capacityUnit` | STRING | não | capacidade | 30 | | m², lugares de palete | Unidade de capacidade | Unidade de capacidade |
| `temperatureControlled` | BOOLEAN | não | condicoes | 40 | | | Temperatura controlada | Temperatura controlada |
| `temperatureMin` | NUMBER | não | condicoes | 50 | °C | `showWhen: {key:"temperatureControlled", equals:true}` | Temperatura mínima suportada | Temperatura mínima exigida |
| `temperatureMax` | NUMBER | não | condicoes | 60 | °C | `showWhen: {key:"temperatureControlled", equals:true}` | Temperatura máxima suportada | Temperatura máxima exigida |
| `certifications` | ARRAY | não | condicoes | 70 | | ISO 9001, ISO 22000, HACCP, GDP, IFS, BRCGS | Certificações | Certificações exigidas |
| `availability` | STRING | não | comercial | 80 | | Imediata, 2 semanas, 1 mês, Sob consulta | Disponibilidade | Prazo necessário |

- `availableArea` mantém a chave e o tipo para não quebrar pesquisa/matching; o label passa a “Capacidade”.
- `capacityUnit` é opcional para não invalidar dados antigos. O formulário deve sugerir `m²`, ou `lugares de palete` quando `storageType = "Paletes"`.
- Help text sugerido para `availableArea`: “Indica o número e escolhe a unidade ao lado.”
- Help text sugerido para `capacityUnit`: “Usa ‘lugares de palete’ quando o tipo for Paletes.”

## Comportamento do formulário

1. **Inputs tipados**:
   - STRING com `options` → `Select`.
   - ARRAY com `options` → grupo de checkboxes acessível (sem combobox complexo).
   - NUMBER/INTEGER → `Input type=number`, com `min`/`max`/`step` de `validationRules` e unidade visível.
   - BOOLEAN → checkbox/switch com `helpText`.
   - DATE/OBJECT mantêm o comportamento atual.
2. **Condições**: esconder campos cujo `showWhen` não se cumpra; ao esconder, não validar como obrigatório e não enviar o valor.
3. **Grupos**: renderizar secções pela ordem de `sortOrder`; títulos a partir de `group` (ex.: “Essencial”, “Capacidade”, “Condições”, “Comercial”). Campos sem grupo caem em “Atributos”.
4. **Labels por kind**: usar `attributeLabel(definition, kind)`.
5. **Opções inválidas**: se um valor antigo não estiver nas opções, mostrar como opção “legacy” selecionada (não perder dados).
6. **Ações explícitas**:
   - Criar: `Guardar rascunho` (DRAFT) e `Publicar` (ACTIVE).
   - Editar: `Guardar alterações` (mantém estado) e, se aplicável, `Publicar`/`Pausar`.
   - Manter o select de estado apenas como controlo secundário ou remover se simplificar.
7. **Preview**: card lateral/sticky com título, categoria, descrição, atributos visíveis e estado. Sem imagens (não existem).
8. **Acessibilidade**: labels associados, `aria-invalid`, `aria-describedby`, foco no primeiro erro, navegação por teclado nos checkboxes.
9. **Validação cliente**: obrigatórios visíveis; `options`/min/max quando possível; servidor continua autoritativo.

## Validação servidor

- `validateAttributes` deve ignorar campos invisíveis segundo `showWhen` e os valores atuais.
- Validar `showWhen` na definição: shape `{key, equals}`; `key` tem de existir na mesma categoria (quando possível).
- `group`, labels, help/placeholder com limites de tamanho razoáveis.
- Dados antigos sem `capacityUnit` continuam válidos.

## Admin

No editor de categorias, permitir criar/editar os novos campos:

- `group` (texto), `sortOrder` (número), `offerLabel`, `needLabel`, `helpText`, `placeholder`;
- `showWhen` como JSON validado (textarea, tal como `validationRules`);
- mostrar os novos valores na lista de atributos.

## Ficheiros e ownership

Para evitar conflitos, cada agente só toca nos seus ficheiros:

**Agente A — schema/admin/seed**
- `prisma/schema.prisma`
- `prisma/migrations/**` (nova migração)
- `src/server/modules/categories/attributes.ts`
- `src/server/modules/categories/validation.ts`
- `src/server/modules/categories/service.ts` (se necessário)
- `src/features/admin/components/category-manager.tsx`
- `prisma/seed.ts` / `prisma/seed-mockups.ts` (definições de Armazenagem)
- **Não** tocar em `listing-form.tsx`, `messages/*`, `src/lib/listing-attributes.ts`.

**Agente B — formulário/preview/i18n**
- `src/features/listings/components/listing-form.tsx`
- `src/features/listings/components/listing-preview.tsx` (novo)
- `src/features/listings/validation.ts`
- `messages/pt.json`, `messages/en.json` (chaves `Listings` e `Admin` necessárias)
- **Não** tocar em schema, categorias server, admin, seed, `src/lib/listing-attributes.ts`.

**Agente C — testes/QA (só ficheiros novos de teste + relatório)**
- `src/lib/listing-attributes.test.ts`
- `src/features/listings/validation.test.ts` (pode estender)
- `src/server/modules/categories/attributes.test.ts` (pode estender)
- `src/server/modules/categories/validation.test.ts` (pode estender)
- um novo `*.integration.test.ts` para publicar Armazenagem (se viável)
- `docs/eval/` ou `/tmp` para relatório de auditoria de search/matching (não editar código de produção).

## Critérios de aceitação

- `pnpm typecheck` e `pnpm lint` passam.
- `pnpm test` passa.
- `pnpm test:integration` passa (ou falhas explicadas por dependências ainda não integradas).
- Publicar uma oferta de Armazenagem:
  - `storageType` é select com as 5 opções;
  - `temperatureMin/Max` só aparecem com `temperatureControlled = true`;
  - `certifications` é multi-select com opções;
  - labels de offer/need diferem;
  - preview mostra os valores;
  - “Guardar rascunho” cria DRAFT; “Publicar” cria ACTIVE.
- Categorias antigas continuam a funcionar sem os novos campos.
- Nenhuma alteração a search/matching nesta slice (apenas auditoria).

## Chaves i18n sugeridas

`Listings`: `preview`, `previewTitle`, `publishNow`, `saveDraftAction`, `saveChangesAction`, `pauseAction`, `groupAttributes`, `groupEssencial`, `groupCapacidade`, `groupCondicoes`, `groupComercial`, `optionsLegacy`, `capacityUnitHint`, `requiredVisible`.

`Admin.categories`: `attributeFields.group`, `attributeFields.sortOrder`, `attributeFields.offerLabel`, `attributeFields.needLabel`, `attributeFields.helpText`, `attributeFields.placeholder`, `attributeFields.showWhen`, `attributeFields.showWhenHint`.

## Notas

- Manter o estilo e os padrões existentes (Biome, next-intl, componentes `Input/Select/Textarea/Button`).
- Não adicionar dependências.
- Não reverter alterações não relacionadas no worktree.
- Se uma alteração exigir tocar em ficheiros de outro agente, parar e reportar no resultado.

## Estado da implementação (02/12/2026)

Implementado:

- colunas de apresentação em `AttributeDefinition` + migração aditiva aplicada;
- validação server-side de `showWhen` e preservação de valores legacy iguais aos existentes;
- editor admin com os novos campos;
- seed de Armazenagem com 8 atributos, opções, unidades, labels e condições;
- formulário com inputs tipados, grupos, condições, labels offer/need, preview e ações explícitas;
- mensagens pt/en;
- testes unitários, integração (publicação real de Armazenagem) e e2e (opções, condições, preview, rascunho/publicar, edição em pausa).

Adiado para a slice seguinte (auditoria em `/tmp/opencode/armazenagem-followups.md`):

- capacidade e filtros/ordenação unit-aware (`capacityUnit` ainda não entra em `minCapacity` nem no matching);
- semântica de intervalo para `temperatureMin/Max` no matching e filtros de temperatura;
- `capacityUnit` no texto dos embeddings (obriga a subir o template e re-embedar);
- labels offer/need nas explicações de matching;
- normalização dos valores legacy de `storageType` que não estejam nas opções.

