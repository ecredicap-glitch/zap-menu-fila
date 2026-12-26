# Reconciliação do Supabase

## Inspeção remota

O projeto Supabase do FilaPronta possui no histórico remoto as migrations `0000` a `0007`,
`0012` a `0019`. As migrations de demonstração `0008` a `0011` não foram aplicadas.

O checkout continha apenas `0000` a `0018`. A migration remota ausente era:

```text
0019_private_pix_and_payment_guards
```

A `0019_private_pix_and_payment_guards` foi recuperada e versionada neste repositório a partir
das colunas, restrições, gatilhos, políticas RLS, privilégios e funções do banco remoto. Como o
Supabase armazena somente a versão da migration aplicada, não o arquivo SQL original, ela é uma
reconstrução semântica auditável — e não uma cópia literal de um arquivo indisponível.

Não execute `npm run db:migrate` contra o banco remoto: o histórico remoto é do Supabase, não do
Drizzle.

## Estado de pedidos por mesa

Na inspeção remota, a tabela `orders` não possuía `table_number` e a função
`create_table_order` não existia. A próxima alteração de mesas deve usar o número `0020`.

## Divergência de Pix detectada

O banco remoto possui `public.establishment_payment_settings` para os dados de Pix. O código
atual ainda consulta campos de Pix em `public.establishments`. Esta incompatibilidade precisa
ser resolvida antes de habilitar Pix pré-pago ou publicar um piloto: nenhuma chave Pix deve ser
exposta nas consultas públicas de loja ou acompanhamento.

## Ordem segura

1. Atualizar schema, tipos gerados e acessos de Pix para a fonte real de configurações.
2. Criar `0020_table_orders.sql`, revisada contra a assinatura atual de `create_customer_order`.
3. Aplicar somente migrations revisadas pelo mecanismo de migrations do Supabase e validar em
   ambiente de teste antes do piloto.
