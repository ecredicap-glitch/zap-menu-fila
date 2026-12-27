CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'membro'), '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.create_establishment(_name text, _kind text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id uuid;
  base_slug text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF char_length(trim(_name)) < 2 OR char_length(trim(_name)) > 80 THEN
    RAISE EXCEPTION 'Establishment name must have between 2 and 80 characters';
  END IF;
  IF _kind NOT IN ('pizzeria', 'snack_bar') THEN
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
REVOKE EXECUTE ON FUNCTION public.create_establishment(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_establishment(text, text) TO authenticated, service_role;

CREATE POLICY establishments_select_members ON public.establishments FOR SELECT TO authenticated USING (id IN (select public.user_establishment_ids()));
CREATE POLICY establishments_update_owner ON public.establishments FOR UPDATE TO authenticated USING (public.has_establishment_role(id, array['owner']::public.app_role[])) WITH CHECK (public.has_establishment_role(id, array['owner']::public.app_role[]));
CREATE POLICY establishments_delete_owner ON public.establishments FOR DELETE TO authenticated USING (public.has_establishment_role(id, array['owner']::public.app_role[]));
CREATE POLICY members_select_members ON public.establishment_members FOR SELECT TO authenticated USING (establishment_id IN (select public.user_establishment_ids()));
CREATE POLICY members_insert_owner ON public.establishment_members FOR INSERT TO authenticated WITH CHECK (public.has_establishment_role(establishment_id, array['owner']::public.app_role[]));
CREATE POLICY members_update_owner ON public.establishment_members FOR UPDATE TO authenticated USING (public.has_establishment_role(establishment_id, array['owner']::public.app_role[])) WITH CHECK (public.has_establishment_role(establishment_id, array['owner']::public.app_role[]));
CREATE POLICY members_delete_owner ON public.establishment_members FOR DELETE TO authenticated USING (public.has_establishment_role(establishment_id, array['owner']::public.app_role[]));
CREATE POLICY roles_select_own ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
