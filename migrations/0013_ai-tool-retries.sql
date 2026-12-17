-- A retry has its own run and inbox event. Keep the failed attempt so a
-- late write cannot overwrite the replacement, or consume another retry.
ALTER TABLE ai_research_jobs
  ADD COLUMN retry_of uuid UNIQUE REFERENCES ai_research_jobs(id) ON DELETE CASCADE,
  DROP CONSTRAINT ai_research_jobs_conversation_id_message_id_objective_key_key;
CREATE UNIQUE INDEX ai_research_original_objective
  ON ai_research_jobs(conversation_id, message_id, objective_key)
  WHERE retry_of IS NULL;
