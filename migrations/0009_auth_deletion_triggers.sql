-- Auth deletes its user on a separate connection. Its search path and
-- permissions need not include our application tables. Keep each cascade
-- trigger on the same trusted schemas, even when the caller has temp tables.
-- Only the migration owner may attach these functions to new triggers.
REVOKE EXECUTE ON FUNCTION
  public.audit_access(),
  public.protect_last_admin(),
  public.clear_invitation_history(),
  public.clear_legacy_client_history(),
  public.queue_pdf_cleanup(),
  public.protect_extraction_deletion(),
  public.protect_lab_history()
FROM PUBLIC;

-- Run only the trigger bodies as their owner. The Auth role still has no
-- direct access to the application tables or to the cleanup queue.
ALTER FUNCTION public.audit_access()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.protect_last_admin()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.clear_invitation_history()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.clear_legacy_client_history()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.queue_pdf_cleanup()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.protect_extraction_deletion()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.protect_lab_history()
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;
