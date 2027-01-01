# Preparação para operar o FilaPronta

Este roteiro cobre a ativação de uma loja piloto real. Nenhum segredo deve ser commitado, colocado em variável `VITE_` ou enviado pelo chat. Se uma chave Supabase secreta/service role já foi compartilhada fora do painel, revogue-a e gere outra no Supabase Dashboard antes de configurar os ambientes.

## Estado inspecionado em 17/12/2026

- O MCP leu o banco do projeto `filapronta` (`yahuctxmjsefqiskgzwy`) sem executar alterações. As 15 tabelas de `public` existem e têm RLS habilitado.
- O histórico Supabase registra as migrations locais `0000` a `0007` como aplicadas.
- O banco ainda não tem `orders.idempotency_key` nem `conversations.order_draft`; ambas são definidas em `0014_atomic_customer_orders.sql`.
- O MCP não conseguiu fornecer o estado de ciclo de vida do projeto por restrição de permissão. O banco respondeu às leituras do schema e histórico.
- O histórico remoto está em `supabase_migrations.schema_migrations`. A tabela de histórico do Drizzle (`drizzle.__drizzle_migrations`) não existe no projeto remoto.
- O checkout não contém configuração de Railway. O alvo de deploy declarado pelo Vite/Nitro é um Worker Cloudflare chamado `filapronta`.

## 1. Banco Supabase e migrations

Faça backup e confirme o projeto de destino antes de qualquer alteração. Não rode `npm run db:migrate` contra produção: o comando chama o migrador Drizzle, cujo controle de histórico não existe nesse banco, então ele pode tentar reaplicar desde `0000`. Também não rode `supabase db push`, `migration up` ou `db reset` como substituto.

Plano SQL para depois de uma autorização explícita:

| Ordem | Arquivo                                                   | Efeito esperado                                                                                                                     |
| ----- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `drizzle/migrations/0012_fix_establishment_creation.sql`  | Atualiza a função `create_establishment` para validar o nome e criar o perfil/vínculos da loja.                                     |
| 2     | `drizzle/migrations/0013_validate_establishment_name.sql` | Substitui a função anterior pela versão final de validação.                                                                         |
| 3     | `drizzle/migrations/0014_atomic_customer_orders.sql`      | Adiciona a chave idempotente de pedido e o rascunho da conversa; cria `create_customer_order`, liberada apenas para `service_role`. |
| 4     | `drizzle/migrations/0015_store_onboarding.sql`            | Cria `create_establishment_with_menu`, que cria loja, vínculo, categoria e item opcional; execução permitida a `authenticated`.     |

As migrations `0008_seed_demo_establishments.sql`, `0009_seed_demo_pizzas.sql`, `0010_seed_demo_snacks.sql` e `0011_seed_demo_order.sql` são seeds de demonstração e **não devem ser aplicadas no piloto**. Elas criariam registros de exemplo. O histórico remoto ficará sem esses quatro seeds; não os marque como aplicados para ocultar que não foram executados. Faça a aplicação das quatro migrations de schema/funções pela ferramenta de migrations do Supabase, em ordem, com os SQLs revisados. Depois confira o histórico, as duas colunas, as permissões das funções e os avisos de segurança.

As migrations `0012`, `0013` e `0015` usam funções `SECURITY DEFINER` com verificação de `auth.uid()` e revogação para `PUBLIC`/`anon` conforme os arquivos. O Advisor remoto já aponta quatro funções `SECURITY DEFINER` existentes que podem ser executadas por `authenticated` (`change_order_status`, `create_establishment`, `has_establishment_role` e `user_establishment_ids`); elas não podem ser executadas por `anon` e seus corpos conferem o usuário ou papel. Revise esse aviso após a migration `0015`, pois a função de onboarding também será executável por usuários autenticados.

## 2. Supabase Auth

No Dashboard, configure manualmente:

1. Site URL para o domínio HTTPS final do Worker.
2. URL allowlist para o domínio de produção e a rota `/recuperar-senha` (inclua o domínio de preview somente se ele será usado para testar Auth).
3. Provedor Email habilitado, política de confirmação de e-mail definida para o piloto e SMTP capaz de entregar confirmação e recuperação fora da lista interna da organização.
4. Teste de cadastro, confirmação, login, envio do link de recuperação, definição de nova senha e redirecionamento de volta ao painel.
5. Depois de aplicar o plano de migrations, crie/convide o usuário proprietário no Auth. O cadastro confirmado sem vínculo encaminha ao onboarding `/configurar-loja`.

## 3. Cloudflare Worker

O projeto está configurado no Vite/Nitro para `cloudflare-module`, nome `filapronta`; o comando de deploy é `npm run deploy:cloudflare`. No painel Cloudflare, confirme conta, Worker, domínio e HTTPS. Configure no ambiente do Worker:

- Variáveis públicas: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`.
- Secrets: `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_SECRET`, `AI_API_KEY`.
- Variáveis opcionais de IA: `AI_API_URL` e `AI_MODEL`.
- `EVOLUTION_API_URL` como variável do servidor.

Nunca coloque `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_API_KEY` ou `AI_API_KEY` em variável `VITE_`. `SUPABASE_DB_URL` é apenas para manutenção do banco e não deve ser cadastrada no Worker. Gere uma nova chave Supabase secreta no painel caso a anterior tenha sido exposta; atualize os ambientes em que ela for necessária e revogue a antiga.

Faça deploy somente após a aprovação do banco, Auth e secrets. Este trabalho não publica deploy.

### Publicação pelo GitHub com Workers Builds

No Worker `filapronta`, abra **Settings > Build** e selecione o repositório `ecredicap-glitch/zap-menu-fila`, a branch `main` e a raiz do repositório. Use `npm run build` como comando de build e `npx wrangler deploy --config .output/server/wrangler.json` como comando de publicação. O Nitro gera esse arquivo e os arquivos do Worker durante o build.

O comando de publicação roda após o build em cada envio à branch de produção conectada. Conecte essa branch somente quando estiver pronto para publicar. O comando `npm run deploy:cloudflare` também faz o build, portanto não o combine com um build separado no Workers Builds.

As variáveis necessárias durante o build e as disponíveis durante a execução do Worker são configuradas separadamente no painel. Confirme o domínio final e a versão publicada antes do aceite da loja piloto. Consulte a [documentação de Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

### Registro de cada publicação

Registre o SHA do commit usado no build, a versão do Worker, a data e o resultado da publicação. Guarde a referência do build ou do registro de execução junto ao SHA para permitir a comparação posterior.

Na consulta de 18/12/2026, a versão 9 estava ativa e o Cloudflare não retornou um build associado. O GitHub não retornou workflow ou status de CI para `b825bd2`. Para confirmar a origem dessa versão, consulte o registro da execução do Wrangler que a publicou.

## 4. Railway

Em 18/12/2026, o conector mostrou o serviço Evolution API no projeto Railway `zealous-freedom`, com último deploy bem-sucedido em 14/12. A associação ao FilaPronta e o fluxo de WhatsApp ainda não foram confirmados.

Não há `railway.json`, configuração ou serviço Railway declarado neste checkout; o app está configurado para Cloudflare Workers. Confirme manualmente se Railway ainda hospeda algum serviço separado do produto (por exemplo, Evolution API). Se sim, mantenha esse serviço separado, configure nele as credenciais próprias e a URL pública, e aponte `EVOLUTION_API_URL` no Worker. Não configure a chave de serviço Supabase ou a chave de IA no bundle do navegador. O repositório atual não fornece comando ou adaptação para hospedar este Worker no runtime Node do Railway.

## 5. WhatsApp e IA

1. Configure a instância Evolution e o endpoint público `https://<dominio>/api/whatsapp/webhook` para eventos `MESSAGES_UPSERT`.
2. Envie o header `x-webhook-secret` com o secret configurado no Worker.
3. Configure a credencial do provedor compatível com OpenAI e, se necessário, endpoint/modelo.
4. Depois do cadastro da loja piloto, associe em `establishment_integrations` o `provider = 'whatsapp'`, `status = 'connected'` e o identificador da instância. Faça isso pelo fluxo administrativo aprovado; não use linhas de demonstração.
5. Teste deduplicação, resposta humana, confirmação do pedido e indisponibilidade do serviço externo.

## 6. Loja piloto e aceite

Use a [ficha da loja piloto](ficha-loja-piloto.md) para reunir os dados reais e registrar o aceite.

Depois de Auth e migrations:

1. Confirme com a loja piloto o nome, slug, telefone, endereço, horários, categorias, itens, preços e adicionais.
2. O proprietário entra em `/configurar-loja` e cria a loja real, primeira categoria e, se desejar, o primeiro produto. O painel permite incluir e pausar produtos; categorias adicionais/opções ainda exigem o processo administrativo disponível.
3. Faça pedidos reais de teste em retirada e entrega; verifique total calculado no servidor, pedido único ao repetir a requisição e status refletido no acompanhamento.
4. Teste login, isolamento de loja, realtime, recuperação de senha, webhook com segredo inválido, deduplicação e resposta de WhatsApp.
5. Combine responsável pelo painel e contingência para falha do banco, Worker, WhatsApp ou IA.

Pagamento online não está integrado. No piloto, combine pagamento na entrega/retirada e não receba pré-pagamento pelo app.

### WhatsApp no piloto

A variável `WHATSAPP_AI_ENABLED` mantém a IA desligada por padrão. Somente o valor `true` habilita pedidos pela IA. No piloto, o cliente recebe o link do cardápio da loja ou um encaminhamento para a equipe. Códigos de pedidos consultam apenas a loja da conversa. `PUBLIC_APP_URL` é **OBRIGATÓRIA** (sem ela o webhook falha na primeira resposta ao cliente) e define o endereço público usado nos links. Rascunhos de pedidos da IA expiram após 30 minutos.

### Variáveis do piloto

As variáveis com prefixo `VITE_` entram no momento do build; as demais são configuradas como segredos/variáveis de runtime do Worker:

- **Obrigatórias:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `EVOLUTION_WEBHOOK_SECRET`, `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `PUBLIC_APP_URL`.
- **Opcionais:** `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`.
- **Somente se a IA for ligada:** `WHATSAPP_AI_ENABLED`, `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`.

### Limite de requisições (Cloudflare)

Não use limite em memória no Worker (ele não é compartilhado entre instâncias da Cloudflare). No painel da Cloudflare (Security → WAF → Rate limiting rules):

1. Crie uma regra para `POST /api/orders` (por exemplo, 10 requisições por minuto por IP).
2. Crie regras para as rotas `GET /api/store/*` e `GET /api/orders/tracking/*` conforme o tráfego esperado.
3. A quantidade de regras disponíveis depende do plano contratado na Cloudflare.

## Taxa de entrega e horário (migration 0023)

1. Faça backup e aplique `drizzle/migrations/0023_delivery_zones_and_business_hours.sql` pela ferramenta de migrations do Supabase, **antes** de publicar o Worker com esta versão (confirme também que 0020 a 0022 já estão aplicadas).
2. No painel, aba **Entrega & horários**, o dono cadastra bairros e taxas, horários e fuso, e pode pausar os pedidos.
3. Sem bairros não há taxa; sem dias marcados a loja fica sempre aberta.
4. Em bairro fora da lista (quando aceito), a taxa fica "a combinar" e não entra no total nem no QR do Pix antecipado.
5. No WhatsApp com IA, entregas de lojas com bairros cadastrados são direcionadas ao cardápio.
