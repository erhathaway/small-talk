-- Number retries from zero. The original and its replacements share an
-- objective, even if a workflow is redelivered or a provider reloads.
ALTER TABLE ai_research_jobs ADD COLUMN retry_count integer NOT NULL DEFAULT 0;
UPDATE ai_research_jobs SET retry_count = 1 WHERE retry_of IS NOT NULL;
ALTER TABLE ai_research_jobs ADD CONSTRAINT ai_research_retry_limit
  CHECK ((retry_of IS NULL AND retry_count = 0)
      OR (retry_of IS NOT NULL AND retry_count BETWEEN 1 AND 3));
CREATE UNIQUE INDEX ai_research_objective_attempt
  ON ai_research_jobs(conversation_id, message_id, objective_key, retry_count);
DROP INDEX ai_research_original_objective;
