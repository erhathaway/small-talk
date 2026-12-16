CREATE TABLE administrators (
  id uuid PRIMARY KEY REFERENCES neon_auth."user"(id) ON DELETE CASCADE
);

CREATE TABLE providers (
  id uuid PRIMARY KEY REFERENCES neon_auth."user"(id) ON DELETE CASCADE
);

CREATE TABLE provider_invitations (
  email text PRIMARY KEY CHECK (email = lower(trim(email))),
  invited_by uuid REFERENCES administrators(id) ON DELETE SET NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  accepted_by uuid UNIQUE REFERENCES providers(id) ON DELETE CASCADE,
  accepted_at timestamptz,
  CHECK ((accepted_by IS NULL) = (accepted_at IS NULL))
);

CREATE TABLE clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  display_name text
);
CREATE INDEX clients_by_provider ON clients(provider_id);

-- Select seeded identities by immutable ID. Re-registering an email must
-- never confer a development identity or administrator privileges.
CREATE TABLE development_identities (
  role text PRIMARY KEY CHECK (role IN ('provider','admin')),
  user_id uuid NOT NULL UNIQUE REFERENCES neon_auth."user"(id) ON DELETE CASCADE
);

CREATE TABLE access_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  operation text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  record jsonb NOT NULL
);

CREATE FUNCTION audit_access() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  snapshot jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  owner uuid := (snapshot ->> TG_ARGV[0])::uuid;
BEGIN
  -- An account cascade must not recreate history for a deleted owner.
  IF EXISTS (SELECT FROM neon_auth."user" WHERE id = owner) THEN
    INSERT INTO access_audit(owner_id, operation, record)
    VALUES (owner, TG_TABLE_NAME || '.' || TG_OP, snapshot);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER audit_admin AFTER INSERT OR UPDATE OR DELETE ON administrators
FOR EACH ROW EXECUTE FUNCTION audit_access('id');
CREATE TRIGGER audit_provider AFTER INSERT OR UPDATE OR DELETE ON providers
FOR EACH ROW EXECUTE FUNCTION audit_access('id');
CREATE TRIGGER audit_invite AFTER INSERT OR UPDATE OR DELETE ON provider_invitations
FOR EACH ROW EXECUTE FUNCTION audit_access('invited_by');
CREATE TRIGGER audit_client AFTER INSERT OR UPDATE OR DELETE ON clients
FOR EACH ROW EXECUTE FUNCTION audit_access('provider_id');
CREATE TRIGGER audit_seed AFTER INSERT OR UPDATE OR DELETE ON development_identities
FOR EACH ROW EXECUTE FUNCTION audit_access('user_id');
