-- The schedule job's rights on its own tables (found on its first real run, 2026-12-06: "permission denied for table
-- kill_switches"). Supabase's projects here give the secret key's role (service_role) no rights on tables made by our
-- migrations, and the job reads and writes some tables directly as well as through replace_source_sessions and
-- forget_source, which run with the caller's rights. CI's stand-in database used to give every role every right, which
-- hid this; it no longer gives service_role any.
-- Exactly what server/store.js and those two functions do, and nothing more. service_role skips row rules, so these grants
-- are the whole of what the job may do. No other role gains anything.
grant select on public.kill_switches to service_role;
grant select, insert, update on public.job_runs to service_role;
grant select, update (approved, terms_checked) on public.schedule_sources to service_role;
grant select, insert, update, delete on public.source_checks to service_role;
grant select, insert, delete on public.sessions to service_role;
