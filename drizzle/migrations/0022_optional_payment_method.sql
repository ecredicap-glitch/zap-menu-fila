-- 0022: a forma de pagamento do pedido passa a ser opcional (NULL = nao informado).
-- Corrige a 0018: a coluna era NOT NULL com padrao antigo ('na_entrega') que a regra
-- de valores aceitos recusa, e a funcao de pedido grava NULL quando ninguem informa.
ALTER TABLE public.orders
  ALTER COLUMN payment_method DROP NOT NULL,
  ALTER COLUMN payment_method SET DEFAULT NULL;
