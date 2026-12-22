-- SKYGUARD AI schema: profiles, saved places and community reports.
-- Every table has row level security. Column grants stop clients from setting their own role,
-- a report's status or its confirmation count.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'moderator')),
  preferences jsonb not null default '{}'::jsonb check (octet_length(preferences::text) < 4000),
  created_at timestamptz not null default now()
);

create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id text not null check (length(place_id) between 1 and 80),
  place jsonb not null check (octet_length(place::text) < 1000),
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category in ('flood', 'rain', 'storm', 'lightning', 'landslide', 'road', 'power', 'heat', 'snow', 'fog', 'air')),
  description text not null check (length(description) between 10 and 400),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  area text not null check (length(area) between 1 and 80),
  image_path text,
  status text not null default 'unverified' check (status in ('unverified', 'corroborated', 'verified', 'rejected')),
  confirmations integer not null default 0,
  created_at timestamptz not null default now(),
  constraint own_image check (image_path is null or image_path like user_id::text || '/%')
);
create index reports_recent on public.reports (created_at desc);
create index reports_by_user on public.reports (user_id, created_at desc);

create table public.report_confirmations (
  report_id uuid not null references public.reports (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);
create index report_confirmations_by_user on public.report_confirmations (user_id);

-- Helpers -------------------------------------------------------------------

create function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'moderator');
$$;

create function public.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger create_profile after insert on auth.users for each row execute function public.on_new_user();

create function public.on_new_favorite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.favorites where user_id = new.user_id) >= 50 then
    raise exception 'Too many saved places';
  end if;
  return new;
end $$;
create trigger limit_favorites before insert on public.favorites for each row execute function public.on_new_favorite();

-- Rounds the position to about 1 km on the server too, and limits each account to 5 reports an hour.
create function public.on_new_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.lat := round(new.lat::numeric, 2);
  new.lon := round(new.lon::numeric, 2);
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.reports where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many reports in one hour';
  end if;
  return new;
end $$;
create trigger prepare_report before insert on public.reports for each row execute function public.on_new_report();

-- Three independent confirmations move a report from unverified to corroborated. Only a moderator can verify.
create function public.on_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reports
     set confirmations = confirmations + 1,
         status = case when status = 'unverified' and confirmations + 1 >= 3 then 'corroborated' else status end
   where id = new.report_id;
  return new;
end $$;
create trigger count_confirmation after insert on public.report_confirmations for each row execute function public.on_confirmation();

create function public.can_confirm(report uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.reports where id = report and user_id <> (select auth.uid()) and status <> 'rejected');
$$;

create function public.moderate_report(report uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do this' using errcode = '42501';
  end if;
  if new_status not in ('verified', 'rejected') then
    raise exception 'Unknown status';
  end if;
  update public.reports set status = new_status where id = report;
end $$;

revoke execute on function public.is_moderator(), public.can_confirm(uuid), public.moderate_report(uuid, text), public.on_new_user(), public.on_new_favorite(), public.on_new_report(), public.on_confirmation() from public, anon, authenticated;
grant execute on function public.is_moderator() to anon, authenticated;
grant execute on function public.can_confirm(uuid), public.moderate_report(uuid, text) to authenticated;

-- Row level security ----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;
alter table public.report_confirmations enable row level security;

revoke all on public.profiles, public.favorites, public.reports, public.report_confirmations from anon, authenticated;

grant select, update (preferences) on public.profiles to authenticated;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own preferences" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert, update, delete on public.favorites to authenticated;
create policy "own favorites" on public.favorites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.reports to anon, authenticated;
grant insert (category, description, lat, lon, area, image_path), delete on public.reports to authenticated;
create policy "read reports" on public.reports for select to anon, authenticated using (status <> 'rejected' or user_id = (select auth.uid()) or (select public.is_moderator()));
create policy "add own report" on public.reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own report" on public.reports for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_moderator()));

grant select, insert (report_id) on public.report_confirmations to authenticated;
create policy "read own confirmations" on public.report_confirmations for select to authenticated using (user_id = (select auth.uid()));
create policy "confirm others' reports" on public.report_confirmations for insert to authenticated with check (user_id = (select auth.uid()) and public.can_confirm(report_id));

-- Photos: public to read by link, 2 MB JPEG only, written to the owner's own folder -----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-images', 'report-images', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "add own report photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "see own report photo" on storage.objects for select to authenticated
  using (bucket_id = 'report-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_moderator())));
create policy "delete own report photo" on storage.objects for delete to authenticated
  using (bucket_id = 'report-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_moderator())));

-- Live updates ------------------------------------------------------------------

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.reports;
  end if;
end $$;
