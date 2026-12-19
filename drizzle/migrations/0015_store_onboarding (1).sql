CREATE OR REPLACE FUNCTION public.create_establishment_with_menu(
  p_name text,
  p_kind text,
  p_description text,
  p_phone text,
  p_address text,
  p_category_name text,
  p_item_name text DEFAULT NULL,
  p_item_price_cents integer DEFAULT NULL,
  p_item_preparation_minutes integer DEFAULT 20
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_establishment_id uuid;
  v_category_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_category_name IS NULL OR char_length(btrim(p_category_name)) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Invalid category name' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(coalesce(p_item_name, '')), '') IS NOT NULL AND (
       p_item_price_cents IS NULL OR p_item_price_cents NOT BETWEEN 1 AND 1000000
       OR p_item_preparation_minutes IS NULL OR p_item_preparation_minutes NOT BETWEEN 1 AND 180
     ) THEN
    RAISE EXCEPTION 'Invalid first menu item' USING ERRCODE = '22023';
  END IF;

  v_establishment_id := public.create_establishment(p_name, p_kind);

  UPDATE public.establishments
  SET description = left(btrim(coalesce(p_description, '')), 500),
      phone = nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
      address = nullif(left(btrim(coalesce(p_address, '')), 200), ''),
      updated_at = now()
  WHERE id = v_establishment_id;

  INSERT INTO public.categories (establishment_id, name, sort_order)
  VALUES (v_establishment_id, btrim(p_category_name), 0)
  RETURNING id INTO v_category_id;

  IF nullif(btrim(coalesce(p_item_name, '')), '') IS NOT NULL THEN
    INSERT INTO public.menu_items (
      establishment_id, category_id, name, price_cents, preparation_minutes, sort_order
    ) VALUES (
      v_establishment_id, v_category_id, left(btrim(p_item_name), 120),
      p_item_price_cents, p_item_preparation_minutes, 0
    );
  END IF;

  RETURN v_establishment_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_establishment_with_menu(text, text, text, text, text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_establishment_with_menu(text, text, text, text, text, text, text, integer, integer) TO authenticated;
