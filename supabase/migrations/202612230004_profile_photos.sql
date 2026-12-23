begin;

-- One small square picture per account, already cropped by the app. It is kept here and not
-- in file storage, so that it has no address of its own and goes with the account.
create table itinit_private.account_photos (
  account_id uuid primary key references auth.users(id) on delete cascade,
  photo text check (length(photo) <= 60000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);
alter table itinit_private.account_photos enable row level security;

create function itinit_private.trips_of(who uuid) returns setof text
language sql stable set search_path='' as $$
  select id from itinit_private.trips where owner_id=who
  union select trip_id from itinit_private.editors where account_id=who
$$;

-- The caller's own photo, and those of the travelers on the caller's trips. Each photo is
-- sent once, however many trips two people share.
create function public.itinit_photos() returns jsonb
language sql stable security definer set search_path='' as $$
  with links as (
    select l.trip_id,l.traveler_id,l.account_id from itinit_private.traveler_links l
    join itinit_private.account_photos p on p.account_id=l.account_id and p.photo is not null
    where l.trip_id in (select itinit_private.trips_of(auth.uid()))
  )
  select jsonb_build_object(
    'photos',coalesce((select jsonb_object_agg(account_id,photo) from itinit_private.account_photos
      where photo is not null and (account_id=auth.uid() or account_id in (select account_id from links))),'{}'),
    'travelers',coalesce((select jsonb_object_agg(trip_id,people) from (
      select trip_id,jsonb_object_agg(traveler_id,account_id) people from links group by trip_id) t),'{}'))
$$;

-- An empty photo removes it. Everyone who shares a trip hears that there is something to load.
create function public.itinit_save_photo(p_photo text) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if length(p_photo)>60000 or p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Choose another photo' using errcode='22023'; end if;
  insert into itinit_private.account_photos(account_id,photo) values(who,p_photo)
    on conflict (account_id) do update set photo=excluded.photo;
  perform itinit_private.signal(m,'photo',null,null) from (
    select who m union select itinit_private.members(t) from itinit_private.trips_of(who) t) people;
end $$;

revoke all on function itinit_private.trips_of(uuid),public.itinit_photos(),
  public.itinit_save_photo(text) from public,anon,authenticated;
grant execute on function public.itinit_photos(),public.itinit_save_photo(text) to authenticated;

commit;
