-- Admin access adds tools to an existing provider workspace. Give legacy
-- administrators their own provider profile without moving any clients.
INSERT INTO providers (id)
SELECT id FROM administrators
ON CONFLICT (id) DO NOTHING;

-- Both grants share the managed user's ID. Removing admin access leaves the
-- provider intact. Removing the provider also removes its admin privileges.
ALTER TABLE administrators
  DROP CONSTRAINT administrators_id_fkey,
  ADD CONSTRAINT administrators_id_fkey
    FOREIGN KEY (id) REFERENCES providers(id) ON DELETE CASCADE;
