-- Local previews and deployed apps can share a database. The worker that
-- owns the bytes must acknowledge their removal, even after a cascade.
ALTER TABLE lab_documents ADD COLUMN storage text NOT NULL DEFAULT 'local'
  CHECK (storage IN ('local','blob'));
ALTER TABLE pending_file_deletions ADD COLUMN storage text NOT NULL DEFAULT 'local'
  CHECK (storage IN ('local','blob'));
CREATE OR REPLACE FUNCTION queue_pdf_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO pending_file_deletions(document_id, storage) VALUES (OLD.id, OLD.storage);
  RETURN NULL;
END $$;

-- The invitation audit is owned by the inviting admin. Remove its copy of
-- the registration address when the accepted provider leaves.
CREATE FUNCTION clear_invitation_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM access_audit WHERE operation LIKE 'provider_invitations.%'
    AND record->>'email' = OLD.email;
  RETURN NULL;
END $$;
CREATE TRIGGER clear_invitation_history AFTER DELETE ON provider_invitations
FOR EACH ROW EXECUTE FUNCTION clear_invitation_history();
