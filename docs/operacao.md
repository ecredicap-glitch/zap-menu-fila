# Preparação para operação

Esta lista descreve os passos para um piloto com uma loja real. Nenhum segredo deve ser commitado no Git.

## 1. Preparar Supabase de produção

1. Faça backup do banco.
2. Confirme que as migrations `0000` a `0013` já estão aplicadas. Se esta for uma base nova, aplique o histórico na ordem.
3. Aplique `0014_atomic_customer_orders.sql` com `SUPABASE_DB_URL` apontando para o projeto certo: `npm run db:migrate`.
4. Crie o usuário da equipe no Supabase Auth. Após entrar sem vínculo, o proprietário passa pelo onboarding `/configurar-loja`, que cria a loja, o vínculo, a primeira categoria e (opcionalmente) o primeiro item numa transação. Categorias adicionais e opções de produtos ainda exigem cadastro administrativo no banco.
5. Confira RLS, realtime para as tabelas de pedidos e mensagens, e Auth URL allowlist para o domínio de produção.

## 2. Configurar Cloudflare Worker

Use `npx wrangler login` e confira `npx wrangler whoami`. Cadastre no Worker `filapronta` os valores de runtime indicados em `pedidos-compartilhados.md`. Use Secrets para chaves privadas e variáveis públicas apenas para a URL e publishable key do Supabase.

Depois configure o domínio e publique com `npm run deploy:cloudflare`. Verifique que o domínio serve o Worker novo antes de conectar o WhatsApp.

## 3. Conectar WhatsApp e IA

1. Cadastre `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_WEBHOOK_SECRET` no Worker.
2. Cadastre uma credencial de um provedor compatível com OpenAI em `AI_API_KEY`; configure `AI_API_URL` e `AI_MODEL` caso use endpoint/modelo diferentes dos padrões.
3. Configure Evolution para enviar `MESSAGES_UPSERT` ao endpoint público do webhook, com o cabeçalho `x-webhook-secret`.
4. Insira/atualize o registro de `establishment_integrations` para associar a instância à loja real (`provider=whatsapp`, `status=connected`, `external_account_id=<instância>`).

## 4. Conferir os dados da loja

Cadastre slug, nome, telefone, endereço, horários, categorias, produtos, preços, disponibilidade e adicionais. Defina como a loja recebe pedidos, quem monitora o painel e como a equipe assume conversas que precisem de atendimento humano.

## 5. Testar antes de divulgar o link

- Login da equipe e isolamento dos pedidos da loja.
- Pedido web de retirada e de entrega, com itens e adicionais.
- Preço total recalculado no servidor, sem duplicar pedido ao repetir o envio.
- Pedido recebido no painel e alteração de status refletida no acompanhamento.
- Mensagem recebida pelo WhatsApp, resumo correto, confirmação explícita, criação de um único pedido e envio da resposta/link de acompanhamento.
- Webhook com segredo inválido recusado e eventos duplicados ignorados.
- Teste em celular, fora da sessão da equipe.
- Rotina manual de atendimento e procedimento para indisponibilidade do WhatsApp, IA ou banco.

Pagamento online ainda não existe no produto. Para o piloto, equipe e cliente devem combinar o pagamento na entrega ou retirada. Não aceite pré-pagamento pelo app até integrar e testar um provedor.

## Estado conhecido neste checkout (17/12/2026)

- Há `SUPABASE_URL` e publishable key no `.env` local; a chave de serviço, conexão SQL de migração, credenciais Evolution e credencial de IA não estão configuradas neste checkout.
- As migrations `0014` e `0015` ainda aguardam aplicação no banco real; o onboarding depende da função adicionada em `0015`.
- Wrangler está autenticado na conta Cloudflare e o Worker `filapronta` tem deployments publicados.
- `wrangler secret list` retornou vazio para o Worker; ainda é preciso cadastrar secrets de runtime e conferir as variáveis públicas no ambiente.
- O `.env` local foi retirado do índice Git e segue no disco, ignorado pelo `.gitignore`. O histórico verificado continha somente chaves públicas Supabase.
- Sem chave de serviço e URL SQL, não é possível aplicar e conferir o banco de produção neste ambiente.
- Sem secrets de runtime, não se deve substituir a versão atual publicada por esta versão do código.
