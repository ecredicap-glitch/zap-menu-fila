ALTER TABLE public.orders
  ADD COLUMN idempotency_key text;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_establishment_id_idempotency_key_key
  UNIQUE (establishment_id, idempotency_key);

ALTER TABLE public.conversations
  ADD COLUMN order_draft jsonb;

CREATE OR REPLACE FUNCTION public.create_customer_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment public.fulfillment_type,
  p_delivery_address text,
  p_items jsonb,
  p_channel public.order_channel DEFAULT 'digital',
  p_idempotency_key text DEFAULT NULL,
  p_conversation_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store public.establishments%ROWTYPE;
  v_customer_id uuid;
  v_order public.orders%ROWTYPE;
  v_item jsonb;
  v_menu_item public.menu_items%ROWTYPE;
  v_option_ids uuid[];
  v_option_count integer;
  v_unit_price integer;
  v_quantity integer;
  v_line_total integer;
  v_total integer := 0;
  v_prep integer := 5;
  v_active_count integer;
  v_wait_min integer;
  v_phone text;
  v_rows jsonb := '[]'::jsonb;
  v_options jsonb;
BEGIN
  IF p_slug IS NULL OR length(p_slug) > 120
     OR p_customer_name IS NULL OR length(btrim(p_customer_name)) NOT BETWEEN 1 AND 120
     OR p_customer_phone IS NULL
     OR p_fulfillment IS NULL THEN
    RAISE EXCEPTION 'Invalid order details' USING ERRCODE = '22023';
  END IF;

  -- Telefone: apenas digitos, sem zero de tronco; 10/11 digitos recebem DDI 55 (Brasil).
  v_phone := regexp_replace(p_customer_phone, '[^0-9]', '', 'g');
  v_phone := regexp_replace(v_phone, '^0+', '');
  IF length(v_phone) IN (10, 11) THEN
    v_phone := '55' || v_phone;
  END IF;
  IF length(v_phone) NOT BETWEEN 12 AND 15 THEN
    RAISE EXCEPTION 'Invalid customer phone' USING ERRCODE = '22023';
  END IF;
  v_phone := '+' || v_phone;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Invalid order items' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 30 THEN
    RAISE EXCEPTION 'Invalid order items' USING ERRCODE = '22023';
  END IF;
  IF p_fulfillment = 'delivery' AND length(btrim(coalesce(p_delivery_address, ''))) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION 'Delivery address is required' USING ERRCODE = '22023';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    IF length(p_idempotency_key) NOT BETWEEN 8 AND 160 THEN
      RAISE EXCEPTION 'Invalid idempotency key' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_slug || ':' || p_idempotency_key, 0));
  END IF;

  SELECT * INTO v_store FROM public.establishments WHERE slug = p_slug AND is_active FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found' USING ERRCODE = 'P0002';
  END IF;

  -- Idempotencia escopada por loja.
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_order FROM public.orders
      WHERE establishment_id = v_store.id AND idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'id', v_order.id, 'code', v_order.code, 'tracking_token', v_order.tracking_token,
        'total_cents', v_order.total_cents, 'estimated_wait_min', v_order.estimated_wait_min,
        'estimated_wait_max', v_order.estimated_wait_max, 'status', v_order.status,
        'created_at', v_order.created_at
      );
    END IF;
  END IF;

  IF p_conversation_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = p_conversation_id AND c.establishment_id = v_store.id
  ) THEN
    RAISE EXCEPTION 'Conversation does not belong to this store' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Invalid order item' USING ERRCODE = '22023';
    END IF;
    v_quantity := coalesce((v_item->>'quantity')::integer, 0);
    IF v_quantity NOT BETWEEN 1 AND 50 THEN
      RAISE EXCEPTION 'Invalid item quantity' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_menu_item FROM public.menu_items
    WHERE id = (v_item->>'menu_item_id')::uuid
      AND establishment_id = v_store.id AND is_active
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Menu item unavailable' USING ERRCODE = '22023';
    END IF;

    v_options := coalesce(v_item->'options', '[]'::jsonb);
    IF jsonb_typeof(v_options) <> 'array' THEN
      RAISE EXCEPTION 'Invalid item options' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(v_options) > 8 THEN
      RAISE EXCEPTION 'Invalid item options' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(value::uuid), ARRAY[]::uuid[]) INTO v_option_ids
      FROM jsonb_array_elements_text(v_options);
    PERFORM io.id FROM public.item_options io
      WHERE io.establishment_id = v_store.id AND io.menu_item_id = v_menu_item.id
        AND io.is_active AND io.id = ANY(v_option_ids)
      FOR SHARE;
    SELECT count(*), coalesce(sum(io.price_cents), 0)::integer
      INTO v_option_count, v_unit_price
      FROM public.item_options io
      WHERE io.establishment_id = v_store.id AND io.menu_item_id = v_menu_item.id
        AND io.is_active AND io.id = ANY(v_option_ids);
    IF v_option_count <> cardinality(v_option_ids) THEN
      RAISE EXCEPTION 'Invalid or unavailable item option' USING ERRCODE = '22023';
    END IF;
    v_unit_price := v_unit_price + v_menu_item.price_cents;
    v_line_total := v_unit_price * v_quantity;
    v_total := v_total + v_line_total;
    v_prep := greatest(v_prep, v_menu_item.preparation_minutes);
    SELECT coalesce(jsonb_agg(jsonb_build_object('name', io.name, 'price_cents', io.price_cents)), '[]'::jsonb)
      INTO v_options FROM public.item_options io
      WHERE io.establishment_id = v_store.id AND io.menu_item_id = v_menu_item.id
        AND io.is_active AND io.id = ANY(v_option_ids);
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'menu_item_id', v_menu_item.id, 'name', v_menu_item.name,
      'unit_price_cents', v_unit_price, 'quantity', v_quantity,
      'line_total_cents', v_line_total, 'options', v_options
    ));
  END LOOP;

  INSERT INTO public.customers (establishment_id, name, phone, address)
    VALUES (v_store.id, btrim(p_customer_name), v_phone,
      CASE WHEN p_fulfillment = 'delivery' THEN btrim(p_delivery_address) ELSE NULL END)
    ON CONFLICT (establishment_id, phone) DO UPDATE
      SET name = EXCLUDED.name,
          address = coalesce(EXCLUDED.address, public.customers.address),
          updated_at = now()
    RETURNING id INTO v_customer_id;

  SELECT count(*)::integer INTO v_active_count FROM public.orders
    WHERE establishment_id = v_store.id AND status IN ('received', 'confirmed', 'preparing');
  v_wait_min := greatest(5, ceil((v_active_count::numeric / v_store.kitchen_capacity) * v_prep)::integer)
    + v_store.preparation_buffer_minutes
    + CASE WHEN p_fulfillment = 'delivery' THEN v_store.delivery_minutes ELSE 0 END;

  INSERT INTO public.orders (
    establishment_id, customer_id, conversation_id, channel, fulfillment, status,
    total_cents, preparation_minutes, estimated_wait_min, estimated_wait_max,
    delivery_address, idempotency_key
  ) VALUES (
    v_store.id, v_customer_id, p_conversation_id, p_channel, p_fulfillment, 'received',
    v_total, v_prep, v_wait_min, v_wait_min + 8,
    CASE WHEN p_fulfillment = 'delivery' THEN btrim(p_delivery_address) ELSE NULL END,
    p_idempotency_key
  ) RETURNING * INTO v_order;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_rows) LOOP
    INSERT INTO public.order_items (
      establishment_id, order_id, menu_item_id, name_snapshot,
      unit_price_cents, quantity, options, line_total_cents
    ) VALUES (
      v_store.id, v_order.id, (v_item->>'menu_item_id')::uuid,
      v_item->>'name', (v_item->>'unit_price_cents')::integer,
      (v_item->>'quantity')::integer, v_item->'options',
      (v_item->>'line_total_cents')::integer
    );
  END LOOP;

  INSERT INTO public.order_status_history (establishment_id, order_id, status, note)
    VALUES (v_store.id, v_order.id, 'received', 'Pedido criado pelo canal ' || p_channel::text);

  RETURN jsonb_build_object(
    'id', v_order.id, 'code', v_order.code, 'tracking_token', v_order.tracking_token,
    'total_cents', v_order.total_cents, 'estimated_wait_min', v_order.estimated_wait_min,
    'estimated_wait_max', v_order.estimated_wait_max, 'status', v_order.status,
    'created_at', v_order.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_order(text, text, text, public.fulfillment_type, text, jsonb, public.order_channel, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_order(text, text, text, public.fulfillment_type, text, jsonb, public.order_channel, text, uuid) TO service_role;
