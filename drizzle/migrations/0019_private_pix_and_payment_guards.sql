-- 0019: chave Pix em tabela privada, protecao dos campos de pagamento
-- contra alteracao direta pela API e regra do Pix antecipado no banco.

-- 1) Tabela privada com os dados do Pix (somente o dono le e grava)
CREATE TABLE public.establishment_payment_settings (
  establishment_id uuid PRIMARY KEY REFERENCES public.establishments(id) ON DELETE CASCADE,
  pix_key text NOT NULL CHECK (char_length(pix_key) BETWEEN 3 AND 77),
  pix_key_type text NOT NULL CHECK (pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  pix_receiver_name text NOT NULL CHECK (char_length(pix_receiver_name) BETWEEN 1 AND 25),
  pix_receiver_city text NOT NULL CHECK (char_length(pix_receiver_city) BETWEEN 1 AND 15),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER establishment_payment_settings_touch
  BEFORE UPDATE ON public.establishment_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.establishment_payment_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY payment_settings_select_owner ON public.establishment_payment_settings
  FOR SELECT TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));
CREATE POLICY payment_settings_insert_owner ON public.establishment_payment_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));
CREATE POLICY payment_settings_update_owner ON public.establishment_payment_settings
  FOR UPDATE TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]))
  WITH CHECK (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));
CREATE POLICY payment_settings_delete_owner ON public.establishment_payment_settings
  FOR DELETE TO authenticated
  USING (public.has_establishment_role(establishment_id, ARRAY['owner'::public.app_role]));

REVOKE ALL ON public.establishment_payment_settings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.establishment_payment_settings TO authenticated;

-- 2) Copiar dados existentes (se houver) e remover as colunas publicas
INSERT INTO public.establishment_payment_settings
  (establishment_id, pix_key, pix_key_type, pix_receiver_name, pix_receiver_city)
SELECT id, pix_key, pix_key_type, pix_receiver_name, pix_receiver_city
FROM public.establishments
WHERE pix_key IS NOT NULL AND pix_key_type IS NOT NULL
  AND pix_receiver_name IS NOT NULL AND pix_receiver_city IS NOT NULL;

ALTER TABLE public.establishments
  DROP CONSTRAINT establishments_pix_prepaid_requires_key_check,
  DROP CONSTRAINT establishments_pix_key_type_check,
  DROP CONSTRAINT establishments_pix_key_length_check,
  DROP CONSTRAINT establishments_pix_receiver_name_check,
  DROP CONSTRAINT establishments_pix_receiver_city_check,
  DROP COLUMN pix_key,
  DROP COLUMN pix_key_type,
  DROP COLUMN pix_receiver_name,
  DROP COLUMN pix_receiver_city;

-- 3) Regra: so aceita Pix antecipado quem tem chave cadastrada
CREATE FUNCTION public.enforce_pix_prepaid_settings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF 'pix_prepaid' = ANY (NEW.accepted_payment_methods)
     AND NOT EXISTS (
       SELECT 1 FROM public.establishment_payment_settings s WHERE s.establishment_id = NEW.id
     ) THEN
    RAISE EXCEPTION 'Pix key must be configured before accepting prepaid Pix' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER establishments_pix_prepaid_guard
  BEFORE INSERT OR UPDATE OF accepted_payment_methods ON public.establishments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pix_prepaid_settings();

CREATE FUNCTION public.protect_pix_settings_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.establishments e
    WHERE e.id = OLD.establishment_id AND 'pix_prepaid' = ANY (e.accepted_payment_methods)
  ) THEN
    RAISE EXCEPTION 'Remove prepaid Pix from the accepted methods before deleting the Pix key' USING ERRCODE = '23514';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER establishment_payment_settings_delete_guard
  BEFORE DELETE ON public.establishment_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.protect_pix_settings_delete();

REVOKE EXECUTE ON FUNCTION public.enforce_pix_prepaid_settings() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_pix_settings_delete() FROM PUBLIC, anon, authenticated;

-- 4) Campos de pagamento so mudam pelas funcoes (mark_order_paid etc.)
CREATE FUNCTION public.guard_order_payment_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.payment_status <> 'pending' OR NEW.paid_at IS NOT NULL OR NEW.paid_by IS NOT NULL THEN
        RAISE EXCEPTION 'Payment fields can only be set through the payment functions' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
       OR NEW.paid_by IS DISTINCT FROM OLD.paid_by
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.change_for_cents IS DISTINCT FROM OLD.change_for_cents THEN
      RAISE EXCEPTION 'Payment fields can only be changed through the payment functions' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER orders_guard_payment
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_payment_fields();

REVOKE EXECUTE ON FUNCTION public.guard_order_payment_fields() FROM PUBLIC, anon, authenticated;

-- 5) change_order_status: Pix antecipado nao pago nao pode ser confirmado
CREATE OR REPLACE FUNCTION public.change_order_status(_order_id uuid, _new_status public.order_status, _note text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  target_order public.orders%ROWTYPE;
  allowed boolean := false;
BEGIN
  SELECT * INTO target_order FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF NOT public.has_establishment_role(target_order.establishment_id, array['owner', 'attendant', 'kitchen']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  allowed := CASE target_order.status
    WHEN 'received' THEN _new_status IN ('confirmed', 'cancelled')
    WHEN 'confirmed' THEN _new_status IN ('preparing', 'cancelled')
    WHEN 'preparing' THEN _new_status IN ('ready', 'cancelled')
    WHEN 'ready' THEN _new_status IN ('out_for_delivery', 'completed')
    WHEN 'out_for_delivery' THEN _new_status = 'completed'
    ELSE false
  END;
  IF NOT allowed THEN
    RAISE EXCEPTION 'Invalid status transition from % to %', target_order.status, _new_status;
  END IF;
  IF _new_status = 'confirmed'
     AND target_order.payment_method = 'pix_prepaid'
     AND target_order.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'Order is awaiting prepaid Pix payment' USING ERRCODE = '22023';
  END IF;
  UPDATE public.orders
  SET status = _new_status,
      confirmed_at = CASE WHEN _new_status = 'confirmed' THEN now() ELSE confirmed_at END,
      completed_at = CASE WHEN _new_status IN ('completed', 'cancelled') THEN now() ELSE completed_at END,
      updated_at = now()
  WHERE id = _order_id;
  INSERT INTO public.order_status_history (establishment_id, order_id, status, note, changed_by)
  VALUES (target_order.establishment_id, _order_id, _new_status, _note, auth.uid());
  RETURN _order_id;
END;
$function$;
