# Pedidos compartilhados

## Fluxo implementado

- A página `/loja/:slug` carrega loja, cardápio e adicionais ativos do Supabase.
- O checkout público envia IDs de itens/opções e dados de contato. A RPC `create_customer_order` valida a loja, recalcula os valores e grava pedido, itens e histórico em uma transação.
- Pedidos web recebem uma chave idempotente e um token de acompanhamento aleatório. A rota `/api/orders/tracking/:token` retorna apenas o resumo necessário ao cliente.
- O painel autenticado carrega pedidos/conversas da loja do usuário, acompanha alterações por Realtime e avança o status usando `change_order_status`.
- O webhook Evolution valida segredo e instância, deduplica eventos, grava mensagens e usa o gateway de IA no servidor para coletar os dados do pedido. Só grava o pedido após o cliente responder afirmativamente ao resumo determinístico; a gravação usa a mesma RPC do checkout.

## Configuração do servidor

Cadastre estes valores no ambiente de servidor/Cloudflare Secrets. Não use `VITE_` nos nomes das chaves secretas.

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `LOVABLE_API_KEY`
- `EVOLUTION_API_URL`
- `EVOLUTION_API_KEY`
- `EVOLUTION_WEBHOOK_SECRET`

O login do painel também depende das variáveis públicas de autenticação Supabase já usadas pelo projeto: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

Configure o Evolution para enviar eventos de novas mensagens (`MESSAGES_UPSERT`) para `/api/whatsapp/webhook` com o cabeçalho `x-webhook-secret` igual ao segredo cadastrado no servidor e o nome da instância correspondente a `establishment_integrations.external_account_id`.

## Banco

A migration `0014_atomic_customer_orders.sql` adiciona a chave idempotente, o rascunho de pedido na conversa e a RPC transacional. A migration está versionada localmente e **ainda não foi aplicada**. Aplicar em produção somente pelo processo normal de revisão e deploy do projeto.
