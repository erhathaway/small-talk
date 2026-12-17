-- Run only in the disposable migration check. A local superuser normally
-- hides failures that occur when the Auth service deletes an identity.
BEGIN;
CREATE ROLE test_auth_service NOLOGIN;
GRANT USAGE ON SCHEMA neon_auth TO test_auth_service;
GRANT SELECT, DELETE ON neon_auth."user" TO test_auth_service;

INSERT INTO neon_auth."user" (id, name, email, "emailVerified")
VALUES ('10000000-0000-4000-8000-000000000001', 'Test', 'cascade@example.invalid', true);
INSERT INTO providers VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO administrators VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO provider_invitations (email, invited_by, accepted_by, accepted_at)
SELECT 'cascade@example.invalid', user_id, '10000000-0000-4000-8000-000000000001', now()
FROM development_identities WHERE role = 'admin';
INSERT INTO clients (id, provider_id)
VALUES ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
INSERT INTO lab_documents (id, uploaded_by, client_id, filename, sha256, storage)
VALUES ('10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000002', 'test.pdf', repeat('0',64), 'blob');
INSERT INTO lab_extractions (id, document_id, version, status, result)
VALUES ('10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 1, 'ready', '{}');
INSERT INTO result_corrections (extraction_id, observation_id, corrected_by, value, reason)
VALUES ('10000000-0000-4000-8000-000000000004', 'test', '10000000-0000-4000-8000-000000000001', '1', 'test');

-- Protect the same account first. Its email can change without removing
-- the restriction. A second administrator exists, so this exercises the
-- foreign key independently of the last-administrator trigger.
INSERT INTO protected_accounts VALUES ('10000000-0000-4000-8000-000000000001');
SET LOCAL ROLE test_auth_service;
DO $$
BEGIN
  DELETE FROM neon_auth."user" WHERE email = 'cascade@example.invalid';
  RAISE EXCEPTION 'Auth deleted a protected identity';
EXCEPTION WHEN restrict_violation OR foreign_key_violation THEN
  IF NOT EXISTS (SELECT FROM neon_auth."user" WHERE email = 'cascade@example.invalid')
    THEN RAISE EXCEPTION 'Protected identity disappeared'; END IF;
END $$;
RESET ROLE;
DELETE FROM protected_accounts WHERE provider_id = '10000000-0000-4000-8000-000000000001';

SET LOCAL ROLE test_auth_service;
SET LOCAL search_path = neon_auth, pg_catalog;
DELETE FROM neon_auth."user" WHERE email = 'cascade@example.invalid';
RESET ROLE;
RESET search_path;

DO $$
BEGIN
  IF EXISTS (SELECT FROM providers WHERE id = '10000000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT FROM access_audit WHERE record->>'email' = 'cascade@example.invalid')
    OR EXISTS (SELECT FROM result_corrections WHERE extraction_id = '10000000-0000-4000-8000-000000000004')
    OR NOT EXISTS (SELECT FROM pending_file_deletions
      WHERE document_id = '10000000-0000-4000-8000-000000000003'
        AND provider_id = '10000000-0000-4000-8000-000000000001' AND storage = 'blob')
  THEN RAISE EXCEPTION 'Incomplete Auth deletion or missing private file cleanup';
  END IF;
END $$;
ROLLBACK;
