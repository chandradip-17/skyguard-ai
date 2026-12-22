-- SKYGUARD AI schema: profiles, favourite places, weather preferences and community reports.
-- Safe to run more than once: nothing is dropped except this file's own policies and triggers, which are recreated.
-- Every table has row level security. Column grants stop clients from setting their own role,
-- a report's verification status or its confirmation count.

-- Tables ----------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (length(full_name) between 1 and 80),
  avatar_url text check (avatar_url like 'https://%' and length(avatar_url) <= 500),
  role text not null default 'user' check (role in ('user', 'moderator')),
  created_at timestamptz not null default now()
);

create table if not exists public.favorite_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The search service's own ID, so two towns with the same name stay apart and one town is saved once.
  place_id text not null check (length(place_id) between 1 and 80),
  city text not null check (length(city) between 1 and 120),
  region text check (length(region) <= 120),
  country text check (length(country) <= 120),
  country_code text check (length(country_code) = 2),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  constraint favorite_locations_once unique (user_id, place_id)
);

create table if not exists public.weather_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  temperature_unit text not null default 'C' check (temperature_unit in ('C', 'F')),
  wind_unit text not null default 'kmh' check (wind_unit in ('kmh', 'ms', 'mph', 'kn')),
  rain_unit text not null default 'mm' check (rain_unit in ('mm', 'in')),
  clock_format text not null default '24' check (clock_format in ('24', '12')),
  language text not null default 'en' check (language in ('en', 'hi', 'bn', 'es', 'fr')),
  advice_profile text not null default 'citizen' check (advice_profile in ('citizen', 'farmer', 'traveler', 'student')),
  notifications_enabled boolean not null default false,
  notification_types jsonb not null default '{}'::jsonb check (jsonb_typeof(notification_types) = 'object' and octet_length(notification_types::text) < 500),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  report_type text not null check (report_type in ('flood', 'rain', 'storm', 'lightning', 'landslide', 'road', 'power', 'heat', 'snow', 'fog', 'air')),
  description text not null check (length(description) between 10 and 400),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  area text not null check (length(area) between 1 and 80),
  image_path text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'corroborated', 'verified', 'rejected')),
  confirmations integer not null default 0,
  created_at timestamptz not null default now(),
  constraint own_image check (image_path is null or image_path like user_id::text || '/%')
);
create index if not exists community_reports_recent on public.community_reports (created_at desc);
create index if not exists community_reports_by_user on public.community_reports (user_id, created_at desc);

create table if not exists public.report_confirmations (
  report_id uuid not null references public.community_reports (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);
create index if not exists report_confirmations_by_user on public.report_confirmations (user_id);

-- Functions and triggers ------------------------------------------------------

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'moderator');
$$;

-- Sign-up metadata is written by the user, so it is trimmed and checked here and can never block the sign-up.
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  link text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into public.profiles (id, full_name, avatar_url) values (
    new.id,
    nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 80), ''),
    case when link like 'https://%' and length(link) <= 500 then link end
  ) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists create_profile on auth.users;
create trigger create_profile after insert on auth.users for each row execute function public.on_new_user();

-- Accounts made before this file was run get their profile now.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

create or replace function public.on_new_favorite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.favorite_locations where user_id = new.user_id) >= 50 then
    raise exception 'Too many saved places';
  end if;
  return new;
end $$;
drop trigger if exists limit_favorites on public.favorite_locations;
create trigger limit_favorites before insert on public.favorite_locations for each row execute function public.on_new_favorite();

create or replace function public.touch_preferences() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists touch_preferences on public.weather_preferences;
create trigger touch_preferences before insert or update on public.weather_preferences for each row execute function public.touch_preferences();

-- Rounds the position to about 1 km on the server too, and limits each account to 5 reports an hour.
create or replace function public.on_new_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.latitude := round(new.latitude::numeric, 2);
  new.longitude := round(new.longitude::numeric, 2);
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.community_reports where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many reports in one hour';
  end if;
  return new;
end $$;
drop trigger if exists prepare_report on public.community_reports;
create trigger prepare_report before insert on public.community_reports for each row execute function public.on_new_report();

-- Three independent confirmations move a report from unverified to corroborated. Only a moderator can verify.
create or replace function public.on_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.community_reports
     set confirmations = confirmations + 1,
         verification_status = case when verification_status = 'unverified' and confirmations + 1 >= 3 then 'corroborated' else verification_status end
   where id = new.report_id;
  return new;
end $$;
drop trigger if exists count_confirmation on public.report_confirmations;
create trigger count_confirmation after insert on public.report_confirmations for each row execute function public.on_confirmation();

create or replace function public.can_confirm(report uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_reports where id = report and user_id <> (select auth.uid()) and verification_status <> 'rejected');
$$;

create or replace function public.moderate_report(report uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this' using errcode = '42501';
  end if;
  if new_status is null or new_status not in ('verified', 'rejected') then
    raise exception 'Unknown status';
  end if;
  update public.community_reports set verification_status = new_status where id = report;
end $$;

revoke execute on function public.is_moderator(), public.can_confirm(uuid), public.moderate_report(uuid, text), public.on_new_user(), public.on_new_favorite(), public.touch_preferences(), public.on_new_report(), public.on_confirmation() from public, anon, authenticated;
grant execute on function public.is_moderator() to anon, authenticated;
grant execute on function public.can_confirm(uuid), public.moderate_report(uuid, text) to authenticated;

-- Row level security ----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.favorite_locations enable row level security;
alter table public.weather_preferences enable row level security;
alter table public.community_reports enable row level security;
alter table public.report_confirmations enable row level security;

revoke all on public.profiles, public.favorite_locations, public.weather_preferences, public.community_reports, public.report_confirmations from anon, authenticated;

-- Profiles: private. The role is not writable from the app.
grant select, update (full_name, avatar_url) on public.profiles to authenticated;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Favourite places and preferences: private.
grant select, insert, delete on public.favorite_locations to authenticated;
drop policy if exists "own favorites" on public.favorite_locations;
create policy "own favorites" on public.favorite_locations for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.weather_preferences to authenticated;
drop policy if exists "own preferences" on public.weather_preferences;
create policy "own preferences" on public.weather_preferences for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Reports: public to read, except who wrote them. Only signed-in people can add one, and nobody can edit one.
grant select (id, report_type, description, latitude, longitude, area, image_path, verification_status, confirmations, created_at) on public.community_reports to anon;
grant select on public.community_reports to authenticated;
grant insert (report_type, description, latitude, longitude, area, image_path), delete on public.community_reports to authenticated;
drop policy if exists "read reports" on public.community_reports;
create policy "read reports" on public.community_reports for select to anon, authenticated using (verification_status <> 'rejected' or user_id = (select auth.uid()) or (select public.is_moderator()));
drop policy if exists "add own report" on public.community_reports;
create policy "add own report" on public.community_reports for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "delete own report" on public.community_reports;
create policy "delete own report" on public.community_reports for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_moderator()));

grant select, insert (report_id) on public.report_confirmations to authenticated;
drop policy if exists "read own confirmations" on public.report_confirmations;
create policy "read own confirmations" on public.report_confirmations for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "confirm others' reports" on public.report_confirmations;
create policy "confirm others' reports" on public.report_confirmations for insert to authenticated with check (user_id = (select auth.uid()) and public.can_confirm(report_id));

-- Photos: public to read by link, 2 MB JPEG only, written to the owner's own folder -----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-images', 'report-images', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "add own report photo" on storage.objects;
create policy "add own report photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "see own report photo" on storage.objects;
create policy "see own report photo" on storage.objects for select to authenticated
  using (bucket_id = 'report-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_moderator())));
drop policy if exists "delete own report photo" on storage.objects;
create policy "delete own report photo" on storage.objects for delete to authenticated
  using (bucket_id = 'report-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_moderator())));

-- Live updates ------------------------------------------------------------------

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'community_reports') then
    alter publication supabase_realtime add table public.community_reports;
  end if;
end $$;
