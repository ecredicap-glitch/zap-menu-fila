# Plano de ativação do piloto FilaPronta

O código está preparado para o piloto depois dos checks locais. A ativação ainda depende de migrations no Supabase, configuração manual dos serviços, dados reais da loja e autorização do proprietário para qualquer alteração remota. O checklist detalhado está em [`operacao.md`](operacao.md).

## Preparação local

- [x] Implementar fluxo de recuperação de senha e mensagens de Auth em português.
- [x] Verificar sessão antes de carregar o painel e permitir onboarding somente a usuário autenticado sem loja.
- [x] Tipar o RPC de onboarding e tratar migration ausente sem exibir erro interno do banco.
- [x] Documentar que `npm run db:migrate` não é seguro contra o banco remoto atual.
- [ ] Validar o piloto de ponta a ponta em produção após a configuração e autorização.

## Ações remotas pendentes

- [ ] Fazer backup e aplicar migrations `0012` a `0015` em ordem via ferramenta de migrations Supabase, após autorização explícita.
- [ ] Não aplicar `0008` a `0011`: são seeds de demonstração.
- [ ] Revisar Advisor/RLS após as migrations e confirmar as permissões das funções.
- [ ] Configurar Site URL, allowlist, confirmações e entrega de e-mail Auth.
- [ ] Configurar variáveis e secrets do Worker Cloudflare e validar domínio HTTPS antes do deploy.
- [ ] Confirmar se Railway hospeda um serviço auxiliar, pois este repo só configura Cloudflare Workers.
- [ ] Configurar Evolution/WhatsApp e fornecedor compatível com OpenAI.
- [ ] Escolher a loja piloto, usuário proprietário e conteúdo real do cardápio.

## Aceite do piloto

- [ ] Cadastro/confirmação, login, recuperação de senha, logout e bloqueio de `/painel` e `/configurar-loja` sem sessão.
- [ ] Usuário sem vínculo conclui onboarding e abre o painel; usuário com vínculo retorna ao painel.
- [ ] Loja, categoria, menu, pedidos, status e Realtime funcionam sob RLS.
- [ ] Pedido web de retirada e entrega, total calculado no servidor, idempotência e acompanhamento público.
- [ ] WhatsApp: recebimento, deduplicação, confirmação explícita, pedido único e resposta humana.
- [ ] Contingência definida para falha de Auth, banco, Worker, WhatsApp ou IA.

Não há pagamento online. No piloto, pagamento fica combinado na retirada ou entrega.
