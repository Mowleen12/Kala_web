-- Admin project only. Run in the ADMIN Supabase project's SQL editor.
-- Idempotent: safe to re-run.

create extension if not exists "pgcrypto";

create table if not exists public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null,
  admin_email text,
  entity      text not null check (entity in ('profiles','opportunities','applications')),
  action      text not null check (action in ('create','update','delete')),
  entity_id   text,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);

-- RLS on with NO policies: anon/authenticated are fully blocked;
-- only the gateway's service_role (bypassrls) can read/write.
alter table public.admin_audit_log enable row level security;

-- Role assignments for admin-project auth users.
-- Bootstrap the first admin after running this file (SQL editor):
-- insert into public.admin_members (user_id, email, role)
-- select id, email, 'admin' from auth.users where email = 'you@example.com'
-- on conflict (user_id) do update set role = excluded.role, email = excluded.email;
create table if not exists public.admin_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  role       text not null check (role in ('admin','reviewer','auditor')),
  created_at timestamptz not null default now()
);
alter table public.admin_members enable row level security;

-- Internal admin notes keyed to portal applications (application_id is the
-- portal project's uuid; there is intentionally no cross-project FK).
create table if not exists public.admin_review_notes (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  author_id      uuid not null,
  author_email   text,
  body           text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index if not exists admin_review_notes_application_idx
  on public.admin_review_notes (application_id, created_at desc);
alter table public.admin_review_notes enable row level security;

-- Review-note mutations are audited alongside portal mutations.
alter table public.admin_audit_log drop constraint if exists admin_audit_log_entity_check;
alter table public.admin_audit_log add constraint admin_audit_log_entity_check
  check (entity in ('profiles','opportunities','applications','review_notes'));
