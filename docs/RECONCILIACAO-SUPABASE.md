# Reconciliação do Supabase

## Inspeção remota

O projeto Supabase do FilaPronta possui no histórico remoto as migrations `0000` a `0007`,
`0012` a `0019`. As migrations de demonstração `0008` a `0011` não foram aplicadas.

O checkout contém apenas `0000` a `0018`. A migration remota ausente é:

```text
0019_private_pix_and_payment_guards
```

Antes de criar qualquer migration posterior, seu SQL precisa ser recuperado e versionado neste
repositório. Não execute `npm run db:migrate` contra o banco remoto: o histórico remoto é do
Supabase, não do Drizzle.

## Estado de pedidos por mesa

Na inspeção remota, a tabela `orders` não possuía `table_number` e a função
`create_table_order` não existia. A próxima alteração de mesas deve usar o número `0020`,
depois de a migration `0019` ser restaurada.

## Divergência de Pix detectada

O banco remoto possui `public.establishment_payment_settings` para os dados de Pix. O código
atual ainda consulta campos de Pix em `public.establishments`. Esta incompatibilidade precisa
ser resolvida antes de habilitar Pix pré-pago ou publicar um piloto: nenhuma chave Pix deve ser
exposta nas consultas públicas de loja ou acompanhamento.

## Ordem segura

1. Recuperar o SQL exato de `0019_private_pix_and_payment_guards` e adicioná-lo ao repositório.
2. Atualizar schema, tipos gerados e acessos de Pix para a fonte real de configurações.
3. Criar `0020_table_orders.sql`, revisada contra a assinatura atual de `create_customer_order`.
4. Aplicar somente migrations revisadas pelo mecanismo de migrations do Supabase e validar em
   ambiente de teste antes do piloto.
