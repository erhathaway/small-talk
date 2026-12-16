-- Deleting a version directly would also erase its correction history.
-- A legitimate cascade has already removed the parent upload by the time
-- PostgreSQL asks us to delete its versions.
CREATE FUNCTION protect_extraction_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM lab_documents WHERE id = OLD.document_id) THEN
    RAISE EXCEPTION 'Extraction history is immutable. Remove the upload instead.';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER protect_extraction_deletion BEFORE DELETE ON lab_extractions
FOR EACH ROW EXECUTE FUNCTION protect_extraction_deletion();
