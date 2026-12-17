-- Historical cards have already been delivered. Only new requests should
-- trigger a paid assistant turn. Sibling jobs share the same reply run.
ALTER TABLE ai_research_jobs
  ADD COLUMN reply_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN reply_run_id text,
  ADD COLUMN reply_failure text;
ALTER TABLE ai_research_jobs ALTER COLUMN reply_pending SET DEFAULT true;
