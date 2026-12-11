# Política de Segurança

## Versões suportadas

Apenas a branch `main` e a versão publicada em `https://app.capcapacity.tech`
recebem correções de segurança. Branches de trabalho e ambientes de demonstração
não têm garantia de suporte.

## Reportar uma vulnerabilidade

**Não abras uma issue pública.** Usa o reporte privado do GitHub:

<https://github.com/CVPBT/capcapacity/security/advisories/new>

Inclui, se possível:

- descrição do problema e impacto potencial;
- passos para reproduzir (ou prova de conceito);
- versão, commit ou URL afetada;
- configuração relevante (sem segredos);
- sugestão de correção, se tiveres.

Se não conseguires usar o reporte privado, contacta os maintainers através do
repositório e indica apenas que precisas de um canal privado — não publiques
detalhes sensíveis.

## O que esperar

- Confirmação de receção: até 2 dias úteis.
- Avaliação inicial e classificação: até 5 dias úteis.
- Correção: depende da severidade e do impacto, com atualizações durante o
  processo.
- Divulgação coordenada depois da correção; crédito opcional ao reporter.

## Âmbito

Estão no âmbito, entre outros:

- autenticação, sessões, recuperação de password e verificação de email;
- autorização e isolamento entre empresas (multi-tenant);
- exposição de contactos protegidos, negócios e dados pessoais;
- API tRPC, validação de input e uploads;
- headers de segurança, CSP, CSRF e rate limiting;
- segredos ou credenciais expostos no repositório;
- dependências com vulnerabilidades exploráveis no contexto da app.

## Fora de âmbito

- engenharia social, phishing ou ataques físicos;
- DoS/DDoS volumétrico ou testes de carga sem autorização;
- spam ou conteúdo de contas de demonstração;
- relatórios genéricos de scanners sem impacto demonstrável;
- vulnerabilidades em serviços de terceiros (reporta diretamente ao fornecedor).

## Segredos

- Nunca commites `.env`, chaves, tokens ou passwords. Usa [`.env.example`](./.env.example).
- Se um segredo for exposto, revoga-o e roda-o imediatamente; depois remove-o do
  histórico com apoio dos maintainers.
- Os ambientes de CI usam segredos fictícios e descartáveis.

## Boas práticas para contributors

- Não imprimas variáveis de ambiente em logs.
- Valida sempre o input no servidor.
- Não confies em IDs enviados pelo cliente sem verificar a organização e o papel.
- Adiciona testes de regressão para correções de segurança.
