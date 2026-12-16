-- Each replacement gets a fresh ID. A stale browser tab must never cancel
-- a newer invitation or undo a later change to a provider's permissions.
ALTER TABLE provider_invitations
  ADD COLUMN request_id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN grant_consumed_at timestamptz;

UPDATE provider_invitations i SET grant_consumed_at = now()
WHERE i.requested_admin AND EXISTS (
  SELECT FROM access_audit WHERE owner_id = i.accepted_by AND operation = 'administrators.INSERT'
);

-- Serialize removals, including Auth's cascading deletes. The second
-- transaction sees the first removal before deciding whether it can proceed.
CREATE FUNCTION protect_last_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('small-talk:remove-admin'));
  IF NOT EXISTS (SELECT FROM administrators WHERE id <> OLD.id) THEN
    RAISE EXCEPTION 'Keep at least one administrator' USING ERRCODE = '23514';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER keep_admin BEFORE DELETE ON administrators
FOR EACH ROW EXECUTE FUNCTION protect_last_admin();

-- Preserve the original request while consuming its grant exactly once.
-- Removing admin access later must not reopen a verification request.
CREATE FUNCTION consume_admin_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE provider_invitations SET grant_consumed_at = now()
    WHERE accepted_by = NEW.id AND requested_admin AND grant_consumed_at IS NULL;
  RETURN NULL;
END $$;
CREATE TRIGGER consume_grant AFTER INSERT ON administrators
FOR EACH ROW EXECUTE FUNCTION consume_admin_request();

-- Auth stores credentials elsewhere. Only record the acting Small Talk ID
-- alongside the existing application snapshot, never a request body.
CREATE OR REPLACE FUNCTION audit_access() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  snapshot jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  owner uuid := (snapshot ->> TG_ARGV[0])::uuid;
  actor uuid := nullif(current_setting('small_talk.actor', true),'')::uuid;
BEGIN
  IF actor IS NOT NULL THEN
    snapshot := snapshot || jsonb_build_object('actor_id', actor);
  END IF;
  IF EXISTS (SELECT FROM neon_auth."user" WHERE id = owner) THEN
    INSERT INTO access_audit(owner_id, operation, record)
    VALUES (owner, TG_TABLE_NAME || '.' || TG_OP, snapshot);
  END IF;
  RETURN NULL;
END $$;
