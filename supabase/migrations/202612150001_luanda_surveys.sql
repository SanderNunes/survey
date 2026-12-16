-- Luanda Market Survey: authenticated, RLS-protected store.
--
-- STATUS: WRITTEN, NOT APPLIED. Do NOT run against production.
-- Preconditions: decision D1 (Supabase authoritative) approved, Supabase Auth
-- configured with Entra as a managed OIDC provider, applied to a NON-PRODUCTION
-- project first and verified with real Entra-authenticated test users
-- (T23, T24, T25, T38, T39, T42). Until then the Luanda sync keeps Supabase off.
--
-- Unlike the legacy pre-launch tables this is NOT insert-only for `anon`: there is
-- no anon access at all. Client-side validation is not a trust boundary, so the
-- constraints below are the enforceable ones.

create table if not exists public.luanda_customer_surveys (
  survey_id uuid primary key,
  survey_type text not null default 'luanda_customer' check (survey_type = 'luanda_customer'),
  survey_version integer not null check (survey_version > 0),
  schema_version integer not null check (schema_version > 0),
  campaign_id text,
  owner_id uuid not null default auth.uid(),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  received_at timestamptz not null default now(),
  duration_seconds integer check (duration_seconds >= 0),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  review_status text not null default 'unreviewed' check (review_status in ('unreviewed','accepted','flagged')),
  collected_while_mode_unknown boolean not null default false,
  responses jsonb not null,
  check (completed_at >= started_at)
);

create table if not exists public.luanda_retail_surveys (
  survey_id uuid primary key,
  survey_type text not null default 'luanda_retail' check (survey_type = 'luanda_retail'),
  survey_version integer not null check (survey_version > 0),
  schema_version integer not null check (schema_version > 0),
  campaign_id text,
  owner_id uuid not null default auth.uid(),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  received_at timestamptz not null default now(),
  duration_seconds integer check (duration_seconds >= 0),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  review_status text not null default 'unreviewed' check (review_status in ('unreviewed','accepted','flagged')),
  collected_while_mode_unknown boolean not null default false,
  seller_phone text check (seller_phone ~ '^9[0-9]{8}$'),
  gps_latitude numeric(9,6) check (gps_latitude between -90 and 90),
  gps_longitude numeric(9,6) check (gps_longitude between -180 and 180),
  gps_accuracy_m numeric(8,2) check (gps_accuracy_m >= 0),
  responses jsonb not null,
  check (completed_at >= started_at)
);

create table if not exists public.survey_campaigns (
  campaign_id text primary key,
  survey_type text not null check (survey_type in ('luanda_customer','luanda_retail')),
  mode text not null default 'active' check (mode in ('active','paused','disabled')),
  valid_from timestamptz,
  valid_until timestamptz,
  gps_accept_m integer not null default 25 check (gps_accept_m > 0),
  gps_warn_until_m integer not null default 50 check (gps_warn_until_m >= gps_accept_m)
);

create table if not exists public.survey_attachments (
  attachment_id uuid primary key,
  survey_id uuid not null,
  owner_id uuid not null default auth.uid(),
  kind text not null default 'photo' check (kind = 'photo'),
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 15728640),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  upload_status text not null default 'uploaded' check (upload_status in ('uploaded','verified'))
);

create table if not exists public.survey_audit_log (
  log_id uuid primary key,
  owner_id uuid not null default auth.uid(),
  survey_id uuid,
  action_type text not null,
  action_timestamp timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);

alter table public.luanda_customer_surveys enable row level security;
alter table public.luanda_retail_surveys enable row level security;
alter table public.survey_campaigns enable row level security;
alter table public.survey_attachments enable row level security;
alter table public.survey_audit_log enable row level security;

-- Nothing for anon. Authenticated surveyors: insert and read OWN rows only.
revoke all on public.luanda_customer_surveys, public.luanda_retail_surveys,
  public.survey_campaigns, public.survey_attachments, public.survey_audit_log from anon, public;
grant insert, select on public.luanda_customer_surveys, public.luanda_retail_surveys,
  public.survey_attachments to authenticated;
grant insert on public.survey_audit_log to authenticated;
grant select on public.survey_campaigns to authenticated;

create policy luanda_customer_insert_own on public.luanda_customer_surveys
  for insert to authenticated with check (owner_id = auth.uid());
create policy luanda_customer_select_own on public.luanda_customer_surveys
  for select to authenticated using (owner_id = auth.uid());
create policy luanda_retail_insert_own on public.luanda_retail_surveys
  for insert to authenticated with check (owner_id = auth.uid());
create policy luanda_retail_select_own on public.luanda_retail_surveys
  for select to authenticated using (owner_id = auth.uid());
create policy survey_attachments_insert_own on public.survey_attachments
  for insert to authenticated with check (owner_id = auth.uid());
create policy survey_attachments_select_own on public.survey_attachments
  for select to authenticated using (owner_id = auth.uid());
create policy survey_audit_insert_own on public.survey_audit_log
  for insert to authenticated with check (owner_id = auth.uid());
create policy survey_campaigns_read on public.survey_campaigns
  for select to authenticated using (true);
-- No UPDATE or DELETE policy exists, so both are denied. Supervisor/analyst read
-- access is added later through role claims once D12 defines the roles.

-- Private photo bucket: no public URLs. Owner may write only under its own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('luanda-retail-photos', 'luanda-retail-photos', false, 15728640,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy luanda_photos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'luanda-retail-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy luanda_photos_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'luanda-retail-photos' and (storage.foldername(name))[1] = auth.uid()::text);
