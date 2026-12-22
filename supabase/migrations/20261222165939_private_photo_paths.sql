-- Report photos get random names. Before, the folder in a photo's public address was its author's account ID.
-- Storage records who uploaded each file (owner_id), and that is what the rules check now. Run this after the first migration.

alter table public.community_reports drop constraint if exists own_image;

-- As before, plus: a report can only show a photo that its author uploaded.
create or replace function public.on_new_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.latitude := round(new.latitude::numeric, 2);
  new.longitude := round(new.longitude::numeric, 2);
  if new.image_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'report-images' and name = new.image_path and owner_id = new.user_id::text
  ) then
    raise exception 'This photo was not uploaded by you' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.community_reports where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many reports in one hour';
  end if;
  return new;
end $$;

-- Only plain random names are accepted, so an address can never carry an account ID again.
drop policy if exists "add own report photo" on storage.objects;
create policy "add own report photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-images' and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$' and name <> (select auth.uid())::text || '.jpg');
drop policy if exists "see own report photo" on storage.objects;
create policy "see own report photo" on storage.objects for select to authenticated
  using (bucket_id = 'report-images' and (owner_id = (select auth.uid())::text or (select public.is_moderator())));
drop policy if exists "delete own report photo" on storage.objects;
create policy "delete own report photo" on storage.objects for delete to authenticated
  using (bucket_id = 'report-images' and (owner_id = (select auth.uid())::text or (select public.is_moderator())));
