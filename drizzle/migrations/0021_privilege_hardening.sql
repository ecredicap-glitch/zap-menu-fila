-- 0021: reforco de privilegios e ajuste do pagamento padrao em create_table_order.

-- 1) Publico (anon): somente leitura nas tabelas do cardapio publico
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.categories, public.establishments, public.item_options, public.menu_items TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- 2) Pedidos: usuario logado so le; criar e alterar apenas pelas funcoes do banco
REVOKE INSERT, UPDATE, DELETE ON public.orders, public.order_items, public.order_status_history FROM authenticated;

-- 3) create_table_order: o pagamento padrao passa a ser NULL (o servidor sempre informa)
DROP FUNCTION public.create_table_order(text, text, text, jsonb, integer, text, text, integer, text);

CREATE FUNCTION public.create_table_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_items jsonb,
  p_table_number integer,
  p_idempotency_key text DEFAULT NULL,
  p_payment_method text DEFAULT NULL,
  p_change_for_cents integer DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store_id uuid;
  v_existing_table integer;
  v_result jsonb;
  v_order_id uuid;
BEGIN
  IF p_table_number IS NULL OR p_table_number NOT BETWEEN 1 AND 999 THEN
    RAISE EXCEPTION 'Invalid table number' USING ERRCODE = '22023';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT e.id INTO v_store_id
    FROM public.establishments e
    WHERE e.slug = p_slug AND e.is_active = true
    LIMIT 1;

    IF v_store_id IS NOT NULL THEN
      SELECT o.table_number INTO v_existing_table
      FROM public.orders o
      WHERE o.establishment_id = v_store_id
        AND o.idempotency_key = p_idempotency_key
      LIMIT 1;

      IF FOUND AND v_existing_table IS DISTINCT FROM p_table_number THEN
        RAISE EXCEPTION 'Idempotency key already used for another table' USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  v_result := public.create_customer_order(
    p_slug => p_slug,
    p_customer_name => p_customer_name,
    p_customer_phone => p_customer_phone,
    p_fulfillment => 'pickup'::public.fulfillment_type,
    p_delivery_address => NULL,
    p_items => p_items,
    p_channel => 'digital'::public.order_channel,
    p_idempotency_key => p_idempotency_key,
    p_conversation_id => NULL,
    p_payment_method => p_payment_method,
    p_change_for_cents => p_change_for_cents,
    p_notes => p_notes
  );

  v_order_id := (v_result->>'id')::uuid;

  UPDATE public.orders
  SET table_number = p_table_number
  WHERE id = v_order_id
    AND table_number IS DISTINCT FROM p_table_number;

  RETURN v_result || jsonb_build_object(
    'tableNumber', p_table_number,
    'fulfillment', 'dine_in'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_table_order(text, text, text, jsonb, integer, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_table_order(text, text, text, jsonb, integer, text, text, integer, text) TO service_role;
