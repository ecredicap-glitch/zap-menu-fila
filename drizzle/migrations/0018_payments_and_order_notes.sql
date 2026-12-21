-- Pagamentos sem gateway (dinheiro direto na conta da loja), observacoes
-- do pedido, trilha de auditoria de pagamentos e fechamento de caixa.

-- 1) Configuracao de pagamento da loja
ALTER TABLE public.establishments
  ADD COLUMN pix_key text,
  ADD COLUMN pix_key_type text,
  ADD COLUMN pix_receiver_name text,
  ADD COLUMN pix_receiver_city text,
  ADD COLUMN accepted_payment_methods text[] NOT NULL DEFAULT ARRAY['cash', 'card_on_delivery']::text[];

ALTER TABLE public.establishments
  ADD CONSTRAINT establishments_pix_key_type_check
    CHECK (pix_key_type IS NULL OR pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  ADD CONSTRAINT establishments_pix_key_length_check
    CHECK (pix_key IS NULL OR char_length(pix_key) BETWEEN 3 AND 77),
  ADD CONSTRAINT establishments_pix_receiver_name_check
    CHECK (pix_receiver_name IS NULL OR char_length(pix_receiver_name) BETWEEN 1 AND 25),
  ADD CONSTRAINT establishments_pix_receiver_city_check
    CHECK (pix_receiver_city IS NULL OR char_length(pix_receiver_city) BETWEEN 1 AND 15),
  ADD CONSTRAINT establishments_accepted_payment_methods_check
    CHECK (accepted_payment_methods <@ ARRAY['cash', 'card_on_delivery', 'pix_on_delivery', 'pix_prepaid']::text[]),
  ADD CONSTRAINT establishments_pix_prepaid_requires_key_check
    CHECK (
      NOT ('pix_prepaid' = ANY (accepted_payment_methods))
      OR (pix_key IS NOT NULL AND pix_key_type IS NOT NULL
          AND pix_receiver_name IS NOT NULL AND pix_receiver_city IS NOT NULL)
    );

-- 2) Estado de pagamento do pedido
ALTER TABLE public.orders
  ADD COLUMN payment_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN paid_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN change_for_cents integer;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  ADD CONSTRAINT orders_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN
      ('cash', 'card_on_delivery', 'pix_on_delivery', 'pix_prepaid', 'pix_online', 'card_online')),
  ADD CONSTRAINT orders_change_for_check
    CHECK (change_for_cents IS NULL OR change_for_cents > 0),
  ADD CONSTRAINT orders_paid_requires_date_check
    CHECK (payment_status <> 'paid' OR paid_at IS NOT NULL);

CREATE INDEX orders_paid_by_idx ON public.orders (paid_by) WHERE paid_by IS NOT NULL;
CREATE INDEX orders_payment_report_idx
  ON public.orders (establishment_id, created_at, payment_method, payment_status);

-- 3) Trilha de auditoria: quem marcou como pago, quando e de que forma
CREATE TABLE public.payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('marked_paid', 'marked_unpaid', 'refunded', 'method_changed')),
  method text,
  amount_cents integer,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_events_order_idx ON public.payment_events (order_id, created_at);
CREATE INDEX payment_events_establishment_idx ON public.payment_events (establishment_id, created_at DESC);
CREATE INDEX payment_events_actor_idx ON public.payment_events (actor_user_id) WHERE actor_user_id IS NOT NULL;

ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY payment_events_select_staff ON public.payment_events
  FOR SELECT TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role, 'attendant'::public.app_role]));

REVOKE ALL ON public.payment_events FROM anon, authenticated;
GRANT SELECT ON public.payment_events TO authenticated;

-- 4) Marcar pedido como pago (ou desfazer). Somente dono e atendente da loja.
CREATE OR REPLACE FUNCTION public.mark_order_paid(
  p_order_id uuid,
  p_paid boolean DEFAULT true,
  p_method text DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_order_id IS NULL OR p_paid IS NULL THEN
    RAISE EXCEPTION 'Invalid payment update' USING ERRCODE = '22023';
  END IF;
  IF p_method IS NOT NULL AND p_method NOT IN ('cash', 'card_on_delivery', 'pix_on_delivery', 'pix_prepaid') THEN
    RAISE EXCEPTION 'Invalid payment method' USING ERRCODE = '22023';
  END IF;
  IF p_note IS NOT NULL AND char_length(p_note) > 500 THEN
    RAISE EXCEPTION 'Note too long' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR NOT public.has_establishment_role(
       v_order.establishment_id, ARRAY['owner'::public.app_role, 'attendant'::public.app_role]) THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled order cannot change payment' USING ERRCODE = '22023';
  END IF;

  IF p_paid THEN
    UPDATE public.orders
      SET payment_status = 'paid', paid_at = now(), paid_by = auth.uid(),
          payment_method = coalesce(p_method, payment_method)
      WHERE id = v_order.id
      RETURNING * INTO v_order;
    INSERT INTO public.payment_events (establishment_id, order_id, event, method, amount_cents, actor_user_id, note)
      VALUES (v_order.establishment_id, v_order.id, 'marked_paid', v_order.payment_method,
              v_order.total_cents, auth.uid(), nullif(btrim(coalesce(p_note, '')), ''));
  ELSE
    UPDATE public.orders
      SET payment_status = 'pending', paid_at = NULL, paid_by = NULL
      WHERE id = v_order.id
      RETURNING * INTO v_order;
    INSERT INTO public.payment_events (establishment_id, order_id, event, method, amount_cents, actor_user_id, note)
      VALUES (v_order.establishment_id, v_order.id, 'marked_unpaid', v_order.payment_method,
              v_order.total_cents, auth.uid(), nullif(btrim(coalesce(p_note, '')), ''));
  END IF;

  RETURN jsonb_build_object(
    'id', v_order.id, 'payment_status', v_order.payment_status,
    'payment_method', v_order.payment_method, 'paid_at', v_order.paid_at
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_order_paid(uuid, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_order_paid(uuid, boolean, text, text) TO authenticated;

-- 5) Fechamento de caixa: totais por forma e situacao de pagamento
CREATE OR REPLACE FUNCTION public.cash_summary(
  p_establishment_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (method text, pay_status text, orders_count bigint, total_amount_cents bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(o.payment_method, 'not_informed')::text,
         o.payment_status::text,
         count(*)::bigint,
         coalesce(sum(o.total_cents), 0)::bigint
  FROM public.orders o
  WHERE o.establishment_id = p_establishment_id
    AND o.created_at >= p_from
    AND o.created_at < p_to
    AND o.status <> 'cancelled'
    AND public.has_establishment_role(p_establishment_id, ARRAY['owner'::public.app_role, 'attendant'::public.app_role])
  GROUP BY 1, 2
  ORDER BY 1, 2;
$$;

REVOKE EXECUTE ON FUNCTION public.cash_summary(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cash_summary(uuid, timestamptz, timestamptz) TO authenticated;

-- 6) Pedido atomico v2: forma de pagamento, troco e observacoes
DROP FUNCTION public.create_customer_order(text, text, text, public.fulfillment_type, text, jsonb, public.order_channel, text, uuid);

CREATE FUNCTION public.create_customer_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment public.fulfillment_type,
  p_delivery_address text,
  p_items jsonb,
  p_channel public.order_channel DEFAULT 'digital',
  p_idempotency_key text DEFAULT NULL,
  p_conversation_id uuid DEFAULT NULL,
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
  v_item_notes text;
  v_order_notes text;
BEGIN
  IF p_slug IS NULL OR length(p_slug) > 120
     OR p_customer_name IS NULL OR length(btrim(p_customer_name)) NOT BETWEEN 1 AND 120
     OR p_customer_phone IS NULL
     OR p_fulfillment IS NULL THEN
    RAISE EXCEPTION 'Invalid order details' USING ERRCODE = '22023';
  END IF;

  v_order_notes := nullif(btrim(coalesce(p_notes, '')), '');
  IF v_order_notes IS NOT NULL AND char_length(v_order_notes) > 500 THEN
    RAISE EXCEPTION 'Order notes too long' USING ERRCODE = '22023';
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
  IF p_change_for_cents IS NOT NULL AND (p_payment_method IS DISTINCT FROM 'cash' OR p_change_for_cents <= 0) THEN
    RAISE EXCEPTION 'Invalid change amount' USING ERRCODE = '22023';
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
        'created_at', v_order.created_at, 'payment_method', v_order.payment_method,
        'payment_status', v_order.payment_status
      );
    END IF;
  END IF;

  IF p_payment_method IS NOT NULL AND (
       p_payment_method NOT IN ('cash', 'card_on_delivery', 'pix_on_delivery', 'pix_prepaid')
       OR NOT (p_payment_method = ANY (v_store.accepted_payment_methods))
     ) THEN
    RAISE EXCEPTION 'Payment method not accepted by this store' USING ERRCODE = '22023';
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
    v_item_notes := nullif(btrim(coalesce(v_item->>'notes', '')), '');
    IF v_item_notes IS NOT NULL AND char_length(v_item_notes) > 200 THEN
      RAISE EXCEPTION 'Item notes too long' USING ERRCODE = '22023';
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
      'line_total_cents', v_line_total, 'options', v_options,
      'notes', v_item_notes
    ));
  END LOOP;

  IF p_change_for_cents IS NOT NULL AND p_change_for_cents < v_total THEN
    RAISE EXCEPTION 'Change amount is lower than the order total' USING ERRCODE = '22023';
  END IF;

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
    delivery_address, idempotency_key, payment_method, change_for_cents, notes
  ) VALUES (
    v_store.id, v_customer_id, p_conversation_id, p_channel, p_fulfillment, 'received',
    v_total, v_prep, v_wait_min, v_wait_min + 8,
    CASE WHEN p_fulfillment = 'delivery' THEN btrim(p_delivery_address) ELSE NULL END,
    p_idempotency_key, p_payment_method, p_change_for_cents, v_order_notes
  ) RETURNING * INTO v_order;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_rows) LOOP
    INSERT INTO public.order_items (
      establishment_id, order_id, menu_item_id, name_snapshot,
      unit_price_cents, quantity, options, line_total_cents, notes
    ) VALUES (
      v_store.id, v_order.id, (v_item->>'menu_item_id')::uuid,
      v_item->>'name', (v_item->>'unit_price_cents')::integer,
      (v_item->>'quantity')::integer, v_item->'options',
      (v_item->>'line_total_cents')::integer, v_item->>'notes'
    );
  END LOOP;

  INSERT INTO public.order_status_history (establishment_id, order_id, status, note)
    VALUES (v_store.id, v_order.id, 'received', 'Pedido criado pelo canal ' || p_channel::text);

  RETURN jsonb_build_object(
    'id', v_order.id, 'code', v_order.code, 'tracking_token', v_order.tracking_token,
    'total_cents', v_order.total_cents, 'estimated_wait_min', v_order.estimated_wait_min,
    'estimated_wait_max', v_order.estimated_wait_max, 'status', v_order.status,
    'created_at', v_order.created_at, 'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_order(text, text, text, public.fulfillment_type, text, jsonb, public.order_channel, text, uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_order(text, text, text, public.fulfillment_type, text, jsonb, public.order_channel, text, uuid, text, integer, text) TO service_role;
