-- Demotion removes a permission, not the person who issued an invitation.
-- Existing audit snapshots can identify an earlier issuer for this exact
-- request. Never infer an issuer from a reused email address.
ALTER TABLE provider_invitations
  DROP CONSTRAINT provider_invitations_invited_by_fkey,
  ADD CONSTRAINT provider_invitations_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES providers(id) ON DELETE SET NULL;

UPDATE provider_invitations i SET invited_by = (
  SELECT a.owner_id FROM access_audit a
  JOIN providers p ON p.id = a.owner_id
  WHERE a.operation IN ('provider_invitations.INSERT', 'provider_invitations.UPDATE')
    AND a.record->>'request_id' = i.request_id::text
  ORDER BY a.recorded_at DESC LIMIT 1
) WHERE i.invited_by IS NULL;

-- Only the deletion itself knows which uploads committed before a cascade.
-- Keep their owner IDs until cleanup succeeds. Older queued files without
-- this information are still retried by the maintenance command.
ALTER TABLE pending_file_deletions
  ADD COLUMN provider_id uuid,
  ADD COLUMN client_id uuid;

CREATE OR REPLACE FUNCTION queue_pdf_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO pending_file_deletions(document_id, storage, provider_id, client_id)
  VALUES (OLD.id, OLD.storage, OLD.uploaded_by, OLD.client_id);
  RETURN NULL;
END $$;
