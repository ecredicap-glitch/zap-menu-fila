-- Endurecimento: uma instancia de WhatsApp so pode pertencer a uma loja,
-- e privilegios diretos desnecessarios saem de anon/authenticated.
CREATE UNIQUE INDEX establishment_integrations_provider_account_key
  ON public.establishment_integrations (provider, external_account_id)
  WHERE external_account_id IS NOT NULL;

REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
