-- A stand-in for the parts of Supabase our SQL relies on, so the migrations can run in a plain Postgres in CI:
-- the roles, the auth schema with its users table, and auth.uid() / auth.jwt() read from the request's claims.
-- Not used on Supabase itself.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin noinherit;
grant usage on schema public to anon, authenticated, service_role;
-- Not service_role: Supabase's projects here give it no rights on our tables (found 2026-12-06), so neither does CI.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  -- Test accounts made without details are 18 and over; Supabase always sends the sign-up's own.
  raw_user_meta_data jsonb default '{"age_band":"18+"}',
  encrypted_password text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
-- Two-step sign-in's authenticators and the sign-ins open now, as far as 0057 touches them.
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, status text not null default 'verified');
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, created_at timestamptz default now());
-- How each account signs in. identity_data is Supabase's own second copy of what the sign-up page sent.
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  user_id uuid not null references auth.users on delete cascade,
  identity_data jsonb not null,
  provider text not null,
  last_sign_in_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  email text generated always as (lower(identity_data ->> 'email')) stored,
  unique (provider_id, provider)
);
alter table auth.identities enable row level security;
-- As on Supabase, its sign-in service owns the table and writes to both under its own role, which has no rights on our functions.
alter table auth.identities owner to supabase_auth_admin;
grant usage on schema auth to supabase_auth_admin;
grant all on auth.users to supabase_auth_admin;
-- A sign-up as Supabase does one, in its order (github.com/supabase/auth, read 2026-12-23: Signup in internal/api/signup.go, then
-- RemoveUnconfirmedIdentities and Confirm in internal/models/user.go). Tests that only insert into auth.users stop after step 1.
create function auth.stub_sign_up(p_id uuid, p_email text, p_data jsonb) returns void language plpgsql as $$
declare
  -- What the page sent never replaces Supabase's own four.
  copy jsonb := p_data || jsonb_build_object('sub', p_id, 'email', p_email, 'email_verified', false, 'phone_verified', false);
begin
  set local role supabase_auth_admin;
  insert into auth.users (id, email, raw_user_meta_data) values (p_id, p_email, p_data);
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at) values (p_id::text, p_id, copy, 'email', now());
  -- The account's own details are written over with that copy, twice, from the service's memory: our triggers' work isn't in it.
  update auth.users set raw_user_meta_data = copy where id = p_id;
  update auth.users set raw_user_meta_data = copy || '{"email_verified":true}' where id = p_id;
  reset role;
end;
$$;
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
