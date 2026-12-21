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
