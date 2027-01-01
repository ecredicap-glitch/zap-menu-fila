-- 0023: taxa de entrega por bairro (opcional) e bloqueio fora do horario.

-- 1) Configuracao da loja. Os horarios usam a coluna opening_hours ja existente:
--    {} = sempre aberta; {"1":{"open":"18:00","close":"23:30"}} = dia da semana (0 = domingo).
ALTER TABLE public.establishments
  ADD COLUMN accepts_orders boolean NOT NULL DEFAULT true,
  ADD COLUMN delivery_allow_unlisted boolean NOT NULL DEFAULT false,
  ADD COLUMN timezone text NOT NULL DEFAULT 'America/Sao_Paulo'
    CONSTRAINT establishments_timezone_check CHECK (timezone IN (
      'America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Rio_Branco',
      'America/Noronha'));

-- 2) Bairros atendidos. Sem nenhum bairro ativo, nao existe taxa.
CREATE TABLE public.delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  fee_cents integer NOT NULL CHECK (fee_cents BETWEEN 0 AND 100000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX delivery_zones_store_name_key
  ON public.delivery_zones (establishment_id, lower(btrim(name)));

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.delivery_zones FROM anon, authenticated;
GRANT SELECT ON public.delivery_zones TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_zones TO authenticated;
GRANT ALL ON public.delivery_zones TO service_role;

CREATE POLICY delivery_zones_select_public ON public.delivery_zones FOR SELECT TO anon
  USING (is_active AND EXISTS (
    SELECT 1 FROM public.establishments e WHERE e.id = establishment_id AND e.is_active));
CREATE POLICY delivery_zones_select_members ON public.delivery_zones FOR SELECT TO authenticated
  USING (establishment_id IN (SELECT public.user_establishment_ids()));
CREATE POLICY delivery_zones_insert_owner ON public.delivery_zones FOR INSERT TO authenticated
  WITH CHECK (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));
CREATE POLICY delivery_zones_update_owner ON public.delivery_zones FOR UPDATE TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]))
  WITH CHECK (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));
CREATE POLICY delivery_zones_delete_owner ON public.delivery_zones FOR DELETE TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));

-- 3) Pedido: taxa aplicada (NULL = a combinar) e bairro informado.
ALTER TABLE public.orders
  ADD COLUMN delivery_fee_cents integer DEFAULT 0 CHECK (delivery_fee_cents >= 0),
  ADD COLUMN delivery_zone_name text;

-- 4) Loja aberta neste instante? close <= open significa que vira a madrugada.
CREATE FUNCTION public.is_store_open(p_hours jsonb, p_timezone text, p_at timestamptz)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_day integer := extract(dow FROM (p_at AT TIME ZONE p_timezone))::integer;
  v_time text := to_char(p_at AT TIME ZONE p_timezone, 'HH24:MI');
  v_today jsonb;
  v_yesterday jsonb;
BEGIN
  -- Sem nenhum dia numerado (vazio ou formato antigo em texto): sem restricao.
  IF p_hours IS NULL OR NOT p_hours ?| ARRAY['0', '1', '2', '3', '4', '5', '6'] THEN
    RETURN true;
  END IF;
  v_today := p_hours -> v_day::text;
  v_yesterday := p_hours -> ((v_day + 6) % 7)::text;
  IF v_today IS NOT NULL AND v_time >= v_today->>'open'
     AND ((v_today->>'close') <= (v_today->>'open') OR v_time < v_today->>'close') THEN
    RETURN true;
  END IF;
  RETURN v_yesterday IS NOT NULL
    AND (v_yesterday->>'close') <= (v_yesterday->>'open')
    AND v_time < v_yesterday->>'close';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.is_store_open(jsonb, text, timestamptz) FROM PUBLIC, anon, authenticated;

-- 5) Regra aplicada a todo pedido novo, venha do cardapio, da mesa ou do WhatsApp.
CREATE FUNCTION public.apply_order_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store public.establishments%ROWTYPE;
  v_zone public.delivery_zones%ROWTYPE;
  v_zone_id text := nullif(current_setting('app.delivery_zone_id', true), '');
  v_typed text := nullif(btrim(coalesce(current_setting('app.delivery_zone_name', true), '')), '');
BEGIN
  SELECT * INTO v_store FROM public.establishments WHERE id = NEW.establishment_id;
  IF NOT v_store.accepts_orders
     OR NOT public.is_store_open(v_store.opening_hours, v_store.timezone, now()) THEN
    RAISE EXCEPTION 'Store is closed' USING ERRCODE = 'FP001';
  END IF;

  NEW.delivery_fee_cents := 0;
  NEW.delivery_zone_name := NULL;
  IF NEW.fulfillment = 'delivery' AND EXISTS (
    SELECT 1 FROM public.delivery_zones z
    WHERE z.establishment_id = NEW.establishment_id AND z.is_active
  ) THEN
    IF v_zone_id IS NOT NULL THEN
      SELECT * INTO v_zone FROM public.delivery_zones z
      WHERE z.id = v_zone_id::uuid AND z.establishment_id = NEW.establishment_id AND z.is_active;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery zone not served' USING ERRCODE = 'FP002';
      END IF;
      NEW.delivery_fee_cents := v_zone.fee_cents;
      NEW.delivery_zone_name := v_zone.name;
      NEW.total_cents := NEW.total_cents + v_zone.fee_cents;
    ELSIF v_store.delivery_allow_unlisted AND v_typed IS NOT NULL THEN
      NEW.delivery_fee_cents := NULL;
      NEW.delivery_zone_name := left(v_typed, 80);
    ELSE
      RAISE EXCEPTION 'Delivery zone is required' USING ERRCODE = 'FP002';
    END IF;
  END IF;

  IF NEW.change_for_cents IS NOT NULL AND NEW.change_for_cents < NEW.total_cents THEN
    RAISE EXCEPTION 'Change amount is lower than the order total' USING ERRCODE = 'FP003';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_order_rules() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_apply_rules
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.apply_order_rules();

-- 6) Pedido de entrega com bairro escolhido (reaproveita a criacao atual).
CREATE FUNCTION public.create_delivery_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_items jsonb,
  p_zone_id uuid DEFAULT NULL,
  p_zone_name text DEFAULT NULL,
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
BEGIN
  PERFORM set_config('app.delivery_zone_id', coalesce(p_zone_id::text, ''), true);
  PERFORM set_config('app.delivery_zone_name', coalesce(p_zone_name, ''), true);
  RETURN public.create_customer_order(
    p_slug => p_slug,
    p_customer_name => p_customer_name,
    p_customer_phone => p_customer_phone,
    p_fulfillment => 'delivery'::public.fulfillment_type,
    p_delivery_address => p_delivery_address,
    p_items => p_items,
    p_channel => 'digital'::public.order_channel,
    p_idempotency_key => p_idempotency_key,
    p_conversation_id => NULL,
    p_payment_method => p_payment_method,
    p_change_for_cents => p_change_for_cents,
    p_notes => p_notes
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_delivery_order(text, text, text, text, jsonb, uuid, text, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_delivery_order(text, text, text, text, jsonb, uuid, text, text, text, integer, text) TO service_role;
