-- A stand-in for the parts of Supabase our SQL relies on, so the migrations can run in a plain Postgres in CI:
-- the roles, the auth schema with its users table, and auth.uid() / auth.jwt() read from the request's claims.
-- Not used on Supabase itself.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
-- Not service_role: Supabase's projects here give it no rights on our tables (found 2026-12-06), so neither does CI.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  -- Test accounts made without details get an adult's month and year of birth; Supabase always sends the sign-up's own.
  raw_user_meta_data jsonb default '{"birth_year":"1990","birth_month":"1"}',
  encrypted_password text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
-- Two-step sign-in's authenticators and the sign-ins open now, as far as 0057 touches them.
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, status text not null default 'verified');
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade);
create schema extensions;
create extension pgcrypto with schema extensions;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

-- Storage's two tables, as far as our SQL touches them (0044 makes the coach-clips bucket). Like Supabase's, row rules are
-- on and nobody but the storage service may read or write them; files themselves never reach Postgres.
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets,
  name text,
  created_at timestamptz default now()
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
