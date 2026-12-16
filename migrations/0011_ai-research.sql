-- The question remains the anchor even if the conversational reply fails.
CREATE TABLE ai_research_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  message_id uuid NOT NULL,
  question text NOT NULL,
  objective_key text NOT NULL,
  status text NOT NULL DEFAULT 'starting' CHECK (status IN ('starting','running','completed','failed')),
  run_id text UNIQUE,
  findings jsonb,
  failure_code text,
  summary text,
  summary_failure text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  acknowledged_at timestamptz,
  seen_at timestamptz,
  FOREIGN KEY (conversation_id,message_id) REFERENCES ai_messages(conversation_id,id) ON DELETE CASCADE,
  UNIQUE (conversation_id,message_id,objective_key),
  CHECK ((status = 'completed') = (findings IS NOT NULL)),
  CHECK ((status IN ('completed','failed')) = (completed_at IS NOT NULL))
);
CREATE TRIGGER ai_research_jobs_audit AFTER INSERT OR UPDATE ON ai_research_jobs
  FOR EACH ROW EXECUTE FUNCTION ai_audit_write();
