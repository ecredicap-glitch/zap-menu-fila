# Pedidos compartilhados

## Fluxo implementado

- `/loja/:slug` carrega a loja, categorias, itens e adicionais ativos do Supabase.
- O checkout envia IDs de itens/opções e dados de contato. A RPC `create_customer_order` valida a loja, recalcula valores e grava pedido, itens e histórico em uma transação.
- Pedidos web recebem chave idempotente e token aleatório de acompanhamento. `/api/orders/tracking/:token` retorna somente o resumo necessário ao cliente.
- O painel autenticado carrega pedidos e conversas da loja do usuário, recebe atualizações por Realtime e altera status pela RPC `change_order_status`.
- O webhook do Evolution valida segredo e instância, deduplica mensagens, usa um endpoint de IA compatível com OpenAI configurável no servidor e só cria o pedido após confirmação explícita do resumo determinístico.

## Variáveis de ambiente

### Runtime do Worker

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (secret)
- `VITE_SUPABASE_URL` (pública)
- `VITE_SUPABASE_PUBLISHABLE_KEY` (pública)
- `EVOLUTION_API_URL`
- `EVOLUTION_API_KEY` (secret)
- `EVOLUTION_WEBHOOK_SECRET` (secret)
- `AI_API_KEY` (secret; credencial do provedor OpenAI-compatible escolhido)
- `AI_API_URL` (opcional; padrão `https://api.openai.com/v1`)
- `AI_MODEL` (opcional; padrão `gpt-4o-mini`)

Não coloque `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_API_KEY` nem `AI_API_KEY` em variáveis com prefixo `VITE_`. O runtime de IA não depende do Lovable; usa endpoint e credencial configuráveis.

### Operação de migrations

`SUPABASE_DB_URL` é a connection string PostgreSQL do banco de destino e só é necessária para rodar migrations a partir do ambiente de manutenção. Não a configure como secret do Worker. Rode `npm run db:migrate` depois de revisar o destino e garantir backup.

## WhatsApp Evolution

Configure eventos de novas mensagens (`MESSAGES_UPSERT`) para `https://<dominio>/api/whatsapp/webhook`. Envie `x-webhook-secret` com o mesmo segredo configurado no Worker. Em `establishment_integrations`, associe a loja a `provider = 'whatsapp'`, `status = 'connected'` e `external_account_id` igual ao nome da instância. O endpoint de envio `/api/whatsapp/reply` usa a mesma integração.

## Configuração e pendências de produção

- As migrations `0014_atomic_customer_orders.sql` e `0015_store_onboarding.sql` estão versionadas; precisam ser aplicadas ao banco de produção antes de aceitar pedidos.
- O onboarding do proprietário cria loja, primeira categoria e opcionalmente um produto. Categorias adicionais e opções ainda exigem cadastro administrativo no banco.
- Pagamento online não está integrado. O pedido pode ser operado como pagamento combinado na entrega/retirada, mas cobrança online requer integração própria.
