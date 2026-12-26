-- Recuperada do estado remoto do Supabase em 2026-12-08.
-- Esta migration desloca chaves Pix para uma tabela privada e protege os
-- campos de pagamento de atualizacoes diretas pelo cliente.

CREATE TABLE public.establishment_payment_settings (
  establishment_id uuid PRIMARY KEY REFERENCES public.establishments(id) ON DELETE CASCADE,
  pix_key text NOT NULL CHECK (char_length(pix_key) BETWEEN 3 AND 77),
  pix_key_type text NOT NULL CHECK (pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  pix_receiver_name text NOT NULL CHECK (char_length(pix_receiver_name) BETWEEN 1 AND 25),
  pix_receiver_city text NOT NULL CHECK (char_length(pix_receiver_city) BETWEEN 1 AND 15),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Uma configuracao parcial nunca deve ser descartada silenciosamente durante a migracao.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.establishments
    WHERE pix_key IS NOT NULL
      AND (pix_key_type IS NULL OR pix_receiver_name IS NULL OR pix_receiver_city IS NULL)
  ) THEN
    RAISE EXCEPTION 'Complete Pix settings are required before moving them to private storage'
      USING ERRCODE = '23514';
  END IF;
END;
$$;

INSERT INTO public.establishment_payment_settings (
  establishment_id,
  pix_key,
  pix_key_type,
  pix_receiver_name,
  pix_receiver_city
)
SELECT
  id,
  pix_key,
  pix_key_type,
  pix_receiver_name,
  pix_receiver_city
FROM public.establishments
WHERE pix_key IS NOT NULL;

ALTER TABLE public.establishments
  DROP CONSTRAINT establishments_pix_prepaid_requires_key_check,
  DROP COLUMN pix_key,
  DROP COLUMN pix_key_type,
  DROP COLUMN pix_receiver_name,
  DROP COLUMN pix_receiver_city;

ALTER TABLE public.establishment_payment_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.establishment_payment_settings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.establishment_payment_settings TO authenticated;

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

CREATE OR REPLACE FUNCTION public.enforce_pix_prepaid_settings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF 'pix_prepaid' = ANY (NEW.accepted_payment_methods)
     AND NOT EXISTS (
       SELECT 1
       FROM public.establishment_payment_settings s
       WHERE s.establishment_id = NEW.id
     ) THEN
    RAISE EXCEPTION 'Pix key must be configured before accepting prepaid Pix' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER establishments_pix_prepaid_guard
  BEFORE INSERT OR UPDATE OF accepted_payment_methods ON public.establishments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pix_prepaid_settings();

CREATE OR REPLACE FUNCTION public.protect_pix_settings_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.establishments e
    WHERE e.id = OLD.establishment_id
      AND 'pix_prepaid' = ANY (e.accepted_payment_methods)
  ) THEN
    RAISE EXCEPTION 'Remove prepaid Pix from the accepted methods before deleting the Pix key'
      USING ERRCODE = '23514';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER establishment_payment_settings_delete_guard
  BEFORE DELETE ON public.establishment_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.protect_pix_settings_delete();

CREATE TRIGGER establishment_payment_settings_touch
  BEFORE UPDATE ON public.establishment_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.guard_order_payment_fields()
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

REVOKE ALL ON FUNCTION public.enforce_pix_prepaid_settings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_pix_settings_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_order_payment_fields() FROM PUBLIC, anon, authenticated;
