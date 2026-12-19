CREATE OR REPLACE FUNCTION public.create_establishment(_name text, _kind text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  new_id uuid;
  base_slug text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _name IS NULL OR char_length(trim(_name)) < 2 OR char_length(trim(_name)) > 80 THEN
    RAISE EXCEPTION 'Establishment name must have between 2 and 80 characters';
  END IF;
  IF _kind IS NULL OR _kind NOT IN ('pizzeria', 'snack_bar') THEN
    RAISE EXCEPTION 'Invalid establishment kind';
  END IF;
  INSERT INTO public.profiles (id) VALUES (auth.uid()) ON CONFLICT (id) DO NOTHING;
  base_slug := trim(BOTH '-' FROM regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g'));
  IF base_slug = '' THEN base_slug := 'estabelecimento'; END IF;
  INSERT INTO public.establishments (owner_id, name, slug, kind)
  VALUES (auth.uid(), trim(_name), base_slug || '-' || substr(gen_random_uuid()::text, 1, 6), _kind)
  RETURNING id INTO new_id;
  INSERT INTO public.establishment_members (establishment_id, user_id) VALUES (new_id, auth.uid());
  INSERT INTO public.user_roles (establishment_id, user_id, role) VALUES (new_id, auth.uid(), 'owner');
  RETURN new_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_establishment(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_establishment(text, text) TO authenticated;
