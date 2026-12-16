-- Provider notes stay separate from the facts printed in a report.
ALTER TABLE clients ADD COLUMN context jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE clients ADD UNIQUE (provider_id, id);

CREATE TABLE lab_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  uploaded_by uuid NOT NULL,
  filename text NOT NULL,
  sha256 text NOT NULL CHECK (length(sha256) = 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (uploaded_by, client_id) REFERENCES clients(provider_id, id) ON DELETE CASCADE
);
CREATE INDEX documents_by_client ON lab_documents(client_id, sha256);

-- A retry fills the same version. A deliberate reread allocates a new one.
CREATE TABLE lab_extractions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES lab_documents(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','ready','ready_with_issues','failed')),
  execution_id text UNIQUE,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version),
  CHECK ((status IN ('ready','ready_with_issues')) = (result IS NOT NULL))
);

CREATE TABLE result_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  extraction_id uuid NOT NULL REFERENCES lab_extractions(id) ON DELETE CASCADE,
  observation_id text NOT NULL,
  corrected_by uuid NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  value text NOT NULL CHECK (length(trim(value)) > 0),
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX corrections_by_version ON result_corrections(extraction_id, created_at);

CREATE FUNCTION protect_lab_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'lab_extractions' THEN
    IF OLD.status = 'processing' AND NEW.document_id = OLD.document_id
      AND NEW.id = OLD.id AND NEW.version = OLD.version THEN RETURN NEW; END IF;
  ELSIF TG_OP = 'DELETE' AND (
    NOT EXISTS (SELECT FROM lab_extractions WHERE id = OLD.extraction_id)
    OR NOT EXISTS (SELECT FROM providers WHERE id = OLD.corrected_by)
  ) THEN RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Lab history is immutable';
END $$;
CREATE TRIGGER protect_extraction BEFORE UPDATE ON lab_extractions
FOR EACH ROW EXECUTE FUNCTION protect_lab_history();
CREATE TRIGGER protect_correction BEFORE UPDATE OR DELETE ON result_corrections
FOR EACH ROW EXECUTE FUNCTION protect_lab_history();

-- Avoid retaining patient names or report contents in an account-wide log.
-- Each audit entry shares the lifetime of its client and, when applicable, PDF.
DROP TRIGGER audit_client ON clients;
CREATE TABLE lab_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  document_id uuid REFERENCES lab_documents(id) ON DELETE CASCADE,
  operation text NOT NULL,
  entity_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lab_audit_client ON lab_audit(client_id);
CREATE INDEX lab_audit_document ON lab_audit(document_id);

CREATE FUNCTION audit_lab_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  client uuid;
  document uuid;
BEGIN
  IF TG_TABLE_NAME = 'clients' THEN client := NEW.id;
  ELSIF TG_TABLE_NAME = 'lab_documents' THEN document := NEW.id;
  ELSIF TG_TABLE_NAME = 'lab_extractions' THEN document := NEW.document_id;
  ELSE
    SELECT document_id INTO document FROM lab_extractions WHERE id = NEW.extraction_id;
  END IF;
  IF document IS NOT NULL THEN
    SELECT client_id INTO STRICT client FROM lab_documents WHERE id = document;
  END IF;
  INSERT INTO lab_audit(client_id, document_id, operation, entity_id)
    VALUES(client,document,TG_TABLE_NAME || '.' || TG_OP,NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER audit_client AFTER INSERT OR UPDATE ON clients FOR EACH ROW EXECUTE FUNCTION audit_lab_write();
CREATE TRIGGER audit_document AFTER INSERT OR UPDATE ON lab_documents FOR EACH ROW EXECUTE FUNCTION audit_lab_write();
CREATE TRIGGER audit_extraction AFTER INSERT OR UPDATE ON lab_extractions FOR EACH ROW EXECUTE FUNCTION audit_lab_write();
CREATE TRIGGER audit_correction AFTER INSERT ON result_corrections FOR EACH ROW EXECUTE FUNCTION audit_lab_write();

-- Keep only the random folder ID until private storage confirms deletion.
-- This also runs when Neon Auth deletes an account and cascades its rows.
CREATE TABLE pending_file_deletions (
  document_id uuid PRIMARY KEY,
  queued_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION queue_pdf_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO pending_file_deletions(document_id) VALUES (OLD.id);
  RETURN NULL;
END $$;
CREATE TRIGGER remove_document AFTER DELETE ON lab_documents FOR EACH ROW EXECUTE FUNCTION queue_pdf_cleanup();

CREATE FUNCTION clear_legacy_client_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM access_audit WHERE operation LIKE 'clients.%' AND record->>'id' = OLD.id::text;
  RETURN NULL;
END $$;
CREATE TRIGGER clear_client_history AFTER DELETE ON clients FOR EACH ROW EXECUTE FUNCTION clear_legacy_client_history();
