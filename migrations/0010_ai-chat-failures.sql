-- Retain a category for the interrupted reply without persisting upstream
-- error text, which can contain request details or credentials.
ALTER TABLE ai_messages ADD COLUMN failure_code text,
  ADD CONSTRAINT ai_messages_failure_status CHECK (
    failure_code IS NULL OR status = 'interrupted'
  );
