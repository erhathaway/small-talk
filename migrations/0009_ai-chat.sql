-- A thread belongs to one provider-client pair even when opened by an admin.
CREATE TABLE ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL,
  client_id uuid NOT NULL,
  coordinator_run_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (provider_id, client_id) REFERENCES clients(provider_id, id) ON DELETE CASCADE
);
CREATE INDEX ai_conversations_owner ON ai_conversations(provider_id, client_id, updated_at DESC);

-- Reserve the question and answer together. Network retries reuse the
-- question ID. Only the bound workflow can finish the reserved answer.
CREATE TABLE ai_messages (
  conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  sequence integer NOT NULL CHECK (sequence > 0),
  role text NOT NULL CHECK (role IN ('user','assistant')),
  status text NOT NULL CHECK (status IN ('generating','completed','interrupted')),
  parts jsonb NOT NULL DEFAULT '[]',
  attempt_id uuid UNIQUE,
  run_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, id),
  UNIQUE (conversation_id, sequence),
  CHECK ((role = 'user' AND status = 'completed' AND attempt_id IS NULL AND run_id IS NULL)
      OR (role = 'assistant' AND attempt_id IS NOT NULL))
);
CREATE UNIQUE INDEX ai_messages_one_generating_per_thread
  ON ai_messages(conversation_id) WHERE status = 'generating';

-- Audit the operation and stable IDs without copying the conversation.
CREATE FUNCTION ai_audit_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_client uuid;
BEGIN
  IF TG_TABLE_NAME = 'ai_conversations' THEN
    owner_client := NEW.client_id;
  ELSE
    SELECT client_id INTO STRICT owner_client FROM ai_conversations WHERE id = NEW.conversation_id;
  END IF;
  INSERT INTO lab_audit(client_id, operation, entity_id)
    VALUES (owner_client, TG_TABLE_NAME || '.' || TG_OP, NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER ai_conversations_audit AFTER INSERT OR UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION ai_audit_write();
CREATE TRIGGER ai_messages_audit AFTER INSERT OR UPDATE ON ai_messages
  FOR EACH ROW EXECUTE FUNCTION ai_audit_write();
