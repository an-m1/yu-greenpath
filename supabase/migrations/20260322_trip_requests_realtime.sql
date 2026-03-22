-- Expose trip_requests to Supabase Realtime so clients can subscribe via postgres_changes.
-- RLS on trip_requests still filters what each user receives.
-- Requires: public.trip_requests exists (see 20260216_trip_request_pipeline_reconcile.sql).
-- If the table is already in the publication, comment out the line below for that database.

alter publication supabase_realtime add table public.trip_requests;
