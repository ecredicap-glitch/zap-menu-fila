# Plano para colocar o FilaPronta no ar

Objetivo: colocar um piloto de uma loja real no ar com pedidos digitais, operação no painel e WhatsApp. Não inclui pagamento online; no piloto, pagamento fica combinado na retirada/entrega.

## Etapa 1 — Corrigir e preparar a aplicação

- [x] Confirmar que o Worker `filapronta` existe na conta Cloudflare conectada.
- [x] Corrigir erro sintático no histórico e validar os novos passos do onboarding.
- [x] Garantir onboarding de loja e primeiro produto numa transação; expor cadastro e pausa de itens no painel.
- [ ] Validar cliente final, painel e webhook com Supabase de staging.
- [x] Executar TypeScript, lint dos arquivos alterados, testes e build de produção.

## Etapa 2 — Preparar serviços de produção

- [ ] Confirmar backup e versão/histórico de migrations do projeto Supabase de produção.
- [ ] Aplicar migrations pendentes somente depois de conferir o banco de destino.
- [ ] Criar usuário proprietário, loja, membro, categorias, itens e adicionais.
- [ ] Cadastrar no Worker as variáveis públicas e secrets necessários: Supabase, Evolution API, segredo do webhook e provedor de IA.
- [ ] Configurar URLs de autenticação e domínio permitido no Supabase.

## Etapa 3 — Publicar e integrar

- [ ] Publicar o build validado com `npm run deploy:cloudflare` (aguarda secrets configurados no Worker).
- [ ] Conferir o domínio e HTTPS.
- [ ] Configurar Evolution para `MESSAGES_UPSERT` no endpoint público `/api/whatsapp/webhook` e vincular a instância à loja.

## Etapa 4 — Teste de aceite do piloto

- [ ] Login da equipe, isolamento da loja e leitura de pedidos.
- [ ] Pedido de retirada e entrega pelo cardápio, incluindo adicional.
- [ ] Mudança de status no painel refletida no acompanhamento do cliente.
- [ ] WhatsApp: mensagem recebida, resumo, confirmação do cliente, pedido único e resposta com link.
- [ ] Recusa de webhook com segredo inválido e deduplicação de evento repetido.
- [ ] Teste em celular e plano de contingência para indisponibilidade.

## Bloqueios que exigem acesso do proprietário

- Credenciais de produção do Supabase e URL de conexão de migração.
- Credenciais de Evolution API e do provedor de IA.
- Escolha/confirmação da loja piloto, nome/slug, telefone, endereço, horários, cardápio e responsável pela operação.
- Backup e autorização do banco de produção antes de aplicar migrations.

O estado dos acessos e pendências deste checkout está em [`operacao.md`](operacao.md). Não registrar valores de secrets neste documento, em issues ou no Git.
