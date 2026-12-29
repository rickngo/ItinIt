begin;

-- Everything about a trip except its plans. It can change without a new revision, such as when a
-- member changes their name, so it always goes along.
create function itinit_private.membership(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with links as (
    select l.*,itinit_private.person(l.account_id) person from itinit_private.traveler_links l where trip_id=t.id
  ), mine as (
    select * from links where account_id=auth.uid()
  )
  select jsonb_build_object(
    'revision',t.revision,
    'role',case when t.owner_id=auth.uid() then 'owner' else 'editor' end,
    'access',jsonb_build_object(
      'linkedIds',(select coalesce(jsonb_agg(traveler_id order by traveler_id),'[]') from links),
      'selfId',(select traveler_id from mine),
      'prompt',not exists(select from mine)
        and exists(select from itinit_private.editors e
          where e.trip_id=t.id and e.account_id=auth.uid() and not e.decided)
        and (select count(*) from links)<(select count(*) from itinit_private.travelers where trip_id=t.id)),
    'automatic',exists(select from mine where automatic),
    'labels',(select coalesce(jsonb_agg(jsonb_build_object('id',traveler_id,'name',person->>'name',
      'initial',upper(left(person->>'last',1)))),'[]') from links where not custom_name),
    'clockTraveler',itinit_private.clock_traveler(t)
  ) || case when t.owner_id=auth.uid() then jsonb_build_object('members',(
    select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'name',itinit_private.person(u.id)->>'name',
      'travelerId',l.traveler_id) order by u.id<>t.owner_id,u.email)
    from itinit_private.members(t.id) m join auth.users u on u.id=m left join links l on l.account_id=m
  )) else '{}' end
$$;

create or replace function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select itinit_private.membership(t) || jsonb_build_object('trip',itinit_private.document(t))
$$;

-- The caller names the revision of each trip they already have. Those come back without their plans.
-- An app from before this names none and gets everything.
drop function public.itinit_load_trips();
create function public.itinit_load_trips(p_known jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(case when p_known->>t.id=t.revision::text
      then itinit_private.membership(t) || jsonb_build_object('id',t.id)
      else itinit_private.workspace(t) end order by t.created_at,t.id),'[]')
    from itinit_private.trips t where t.id in (select itinit_private.trips_of(auth.uid())));
end $$;

-- The same for photos. Versions names every photo there is, and photos holds those the caller lacks.
-- An app from before this knows no versions and gets every photo.
drop function public.itinit_photos();
create function public.itinit_photos(p_known jsonb default null) returns jsonb
language sql stable security definer set search_path='' as $$
  with links as (
    select l.trip_id,l.traveler_id,l.account_id from itinit_private.traveler_links l
    join itinit_private.account_photos p on p.account_id=l.account_id and p.photo is not null
    where l.trip_id in (select itinit_private.trips_of(auth.uid()))
  ), seen as (
    select account_id,photo,md5(photo) version from itinit_private.account_photos
      where photo is not null and (account_id=auth.uid() or account_id in (select account_id from links))
  )
  select jsonb_build_object(
    'photos',coalesce((select jsonb_object_agg(account_id,photo) from seen
      where p_known->>account_id::text is distinct from version),'{}'),
    'travelers',coalesce((select jsonb_object_agg(trip_id,people) from (
      select trip_id,jsonb_object_agg(traveler_id,account_id) people from links group by trip_id) t),'{}'))
    || case when p_known is null then '{}' else jsonb_build_object(
      'versions',coalesce((select jsonb_object_agg(account_id,version) from seen),'{}')) end
$$;

revoke all on function itinit_private.membership(itinit_private.trips),
  public.itinit_load_trips(jsonb),public.itinit_photos(jsonb) from public,anon,authenticated;
grant execute on function public.itinit_load_trips(jsonb),public.itinit_photos(jsonb) to authenticated;

commit;
