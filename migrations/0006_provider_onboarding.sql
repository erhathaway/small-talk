-- A requested admin grant is only an intent until the administrator verifies
-- the person who registered. A managed account created directly has a known ID.
ALTER TABLE provider_invitations
  ADD COLUMN requested_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN created_by_admin boolean NOT NULL DEFAULT false;
