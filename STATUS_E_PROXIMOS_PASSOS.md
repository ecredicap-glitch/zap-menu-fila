# FilaPronta — status e próximos passos

Atualizado em 17/12/2026. Projeto: [ecredicap-glitch/zap-menu-fila](https://github.com/ecredicap-glitch/zap-menu-fila). Supabase: `filapronta` (`yahuctxmjsefqiskgzwy`).

## Consulta operacional de 18/12/2026

- GitHub continua no commit `b825bd2`.
- Cloudflare publicou a versão 9 do Worker `filapronta` às 14h50 de Brasília. Ela recebe 100% do tráfego. O conector não informou o commit de origem.
- O histórico do Supabase continua em `0000–0007`. As migrations `0012–0015` seguem pendentes.
- No Railway existe um serviço chamado Evolution API, com último deploy bem-sucedido em 14/12. A ligação dele ao FilaPronta e o funcionamento do WhatsApp ainda precisam ser validados.
- A validação das páginas públicas desta versão não foi concluída porque o navegador não recebeu permissão para acessá-las.
- A consulta ao banco encontrou zero lojas, categorias, produtos, pedidos e registros de integração. A loja piloto e a associação com WhatsApp ainda não foram cadastradas.
- A [ficha da loja piloto](docs/ficha-loja-piloto.md) reúne os dados necessários e o roteiro de aceite.
- O GitHub não retornou execução de workflow ou status de CI para `b825bd2`. O Cloudflare também não retornou build associado à versão 9. A origem exata segue sem confirmação.

## Preparação local

Foram preparadas mudanças para login, recuperação de senha, proteção das rotas `/painel` e `/configurar-loja`, onboarding e mensagens de erro. Também foram atualizados os documentos operacionais e adicionados testes de mapeamento de erros de autenticação.

**Atenção:** este registro está sendo publicado separadamente. As demais alterações locais do checkout não fazem parte deste arquivo nem deste commit. Consulte o histórico do Git para confirmar quais alterações de código estão no branch remoto.

## Verificações

- Build de produção Vite/Cloudflare: passou.
- Testes: 9 passaram.
- TypeScript: passou antes do último ajuste interrompido em tipagens; repetir `tsc --noEmit` para confirmar o estado final.
- ESLint nos arquivos alterados: passou antes do último ajuste.
- ESLint completo: falhou por problemas de formatação/CRLF espalhados pelo repositório.
- Nenhum deploy foi realizado.

## Banco e migrations

Inspeção remota foi somente leitura. Migrations `0000–0007` constam aplicadas e correspondem à base local. `0012–0015` estão pendentes. `0008–0011` contêm seeds/dados de demonstração e devem ser puladas para o piloto.

Plano proposto, sujeito à revisão final antes de execução:

1. `0012` e `0013`: atualizar funções de criação de estabelecimentos.
2. `0014`: adicionar campos de idempotência e rascunho de conversa e criar função RPC de pedidos.
3. `0015`: adicionar RPC autenticada para onboarding com menu.

O banco remoto não tem a tabela de histórico esperada pelo migrador Drizzle; não usar `npm run db:migrate` no remoto. Nenhuma migration foi aplicada ou registrada. Um alerta do advisor sobre permissões de funções deve ser reavaliado após a futura aplicação.

## Pendências para operar

- Revisar `0012–0015`, confirmar as tipagens e repetir os checks finais.
- Após autorização explícita, aplicar o plano de migrations e validar schema, funções e onboarding no remoto.
- Configurar e validar Supabase Auth: URLs permitidas e redirecionamento de recuperação de senha.
- Configurar build, variáveis e domínio no Cloudflare (o app usa preset Cloudflare Worker).
- Confirmar serviço/processo de deploy no Railway, se esse for o destino operacional; não foi identificada configuração Railway neste checkout.
- Configurar webhook/provedor WhatsApp com credenciais mantidas em ambiente seguro e validar um fluxo ponta a ponta.
- Cadastrar a loja piloto e testar acesso do proprietário, cardápio e ciclo de pedidos.
- Consultar o estado geral do projeto Supabase; a consulta MCP correspondente não foi autorizada.

## Segurança e limites

Não foram lidos arquivos `.env` nem usados valores de chaves. Nenhuma alteração remota, configuração remota de Auth, aplicação/registro de migrations, comando de reset/pull/push de banco, deploy ou dado de demonstração foi feito. Se uma chave secreta Supabase antiga for encontrada, não a reutilize: deixe o campo local vazio e gere uma nova pelo painel.

## Banco e migrations (atualizado em 19/12/2026)

- Migrations 0000–0007 e 0012–0015 aplicadas no Supabase (projeto filapronta).
- 0012–0015 aplicadas em versões corrigidas, com idempotência de pedidos por loja, telefone normalizado com DDI 55, limite de 5 lojas por usuário, search_path fixo nas funções e teto de preço no onboarding.
- 0008–0011 são seeds de demonstração e não foram aplicadas.
- Não usar `npm run db:migrate` no banco remoto de produção.
- Migrations novas só entram com revisão e backup.
