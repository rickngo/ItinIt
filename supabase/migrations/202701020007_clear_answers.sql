-- Creating a trip again, after its answer got lost, answers with the trip that was made. Error 42501 now always means that
-- somebody has no access. An interest always answers about its one activity. And local_day no longer promises Postgres
-- that its answer never changes, because it uses the list of time zones.
begin;

create or replace function public.itinit_create_trip(p_trip jsonb, p_self uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  key uuid:=p_trip->>'id';
  self uuid:=coalesce(p_self,gen_random_uuid());
  t itinit_private.trips;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if key is null then raise exception 'Invalid trip' using errcode='22023'; end if;
  if (p_trip->'schemaVersion'=to_jsonb(itinit_private.trip_format())) is not true then
    raise exception 'ItinIt was updated. Reload the page, then make this change again.'
      using errcode='22023'; end if;
  if (select count(*) from itinit_private.trips where owner_id=who and id<>key)>=100 then
    raise exception 'You already have 100 trips. Delete one to make room.' using errcode='22023'; end if;
  insert into itinit_private.trips(id,owner_id,title,destination,start_date,end_date,time_zone,size_at_most)
    values(key,who,p_trip->>'title',p_trip->>'destination',(p_trip->>'startDate')::date,(p_trip->>'endDate')::date,
      p_trip->>'timeZone',length(p_trip::text)) on conflict do nothing returning * into t;
  if not found then
    select * into t from itinit_private.trips where id=key and owner_id=who;
    if not found then raise exception 'Trip changed' using errcode='40001'; end if;
    return itinit_private.workspace(t);
  end if;
  perform itinit_private.write_records(key,(select jsonb_object_agg(kind,
    jsonb_build_object('saved',coalesce(p_trip->kind,'null'))) from unnest(itinit_private.record_kinds()) kind));
  if p_self is null then perform itinit_private.add_traveler(key,who,self); end if;
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(key,self,who);
  perform itinit_private.check_trip(t);
  return itinit_private.workspace(t);
end $$;

create or replace function public.itinit_assign_traveler(p_id uuid, p_revision integer, p_traveler uuid, p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if (t.revision=p_revision and exists(
    select from itinit_private.travelers where trip_id=p_id and id=p_traveler)) is not true then
    raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if (p_account in (select itinit_private.members(p_id))) is not true then
    raise exception 'Choose a current trip member' using errcode='22023'; end if;
  delete from itinit_private.traveler_links where trip_id=p_id
    and (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  return itinit_private.news(itinit_private.raise_revision(p_id),p_revision);
end $$;

create or replace function public.itinit_change_traveler(p_id uuid, p_revision integer, p_action text, p_traveler uuid,
  p_from uuid default null, p_change jsonb default null, p_confirm_bookings boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine uuid;
  linked uuid;
  people jsonb:=p_change#>'{records,travelers}';
begin
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.news(t,p_revision);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001'; end if;
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links
    where trip_id=p_id and traveler_id=p_traveler;
  if exists(select from itinit_private.travelers where trip_id=p_id and id=p_traveler)
    is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' then
    if (mine is null and itinit_private.ids(people->'saved')=array[p_traveler]
      and people->'removed'='[]') is not true then
      raise exception 'Check the new traveler' using errcode='22023'; end if;
    perform itinit_private.require_same_travelers(p_id,p_change);
    t:=itinit_private.apply_change(t,p_change);
  end if;
  if p_action in ('claim','create','switch') then
    if linked is not null or mine is distinct from p_from
      or (p_action='switch') is distinct from (mine is not null) then
      raise exception 'Traveler link changed' using errcode='40001'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and account_id=who;
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,custom_name)
      select p_id,id,who,p_action='create' and name<>itinit_private.person(who)->>'name'
        from itinit_private.travelers where trip_id=p_id and id=p_traveler;
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
  elsif p_action='unlink' then
    if linked is null then raise exception 'Traveler link changed' using errcode='40001'; end if;
    if who not in (linked,t.owner_id) then
      raise exception 'Only the linked account or trip owner can unlink' using errcode='22023'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='22023'; end if;
    if people is distinct from jsonb_build_object('saved',jsonb_build_array(),
      'removed',jsonb_build_array(p_traveler)) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(p_id,p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
    t:=itinit_private.apply_change(t,p_change);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action not in ('create','delete') then
    t:=itinit_private.raise_revision(p_id);
  end if;
  return itinit_private.news(t,p_revision);
end $$;

drop function public.itinit_set_activity_interest(uuid,uuid,boolean,boolean);
create function public.itinit_set_activity_interest(p_id uuid, p_activity_id uuid, p_interested boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.lock_trip(p_id);
  if p_interested is null then raise exception 'Interest status required' using errcode='22023'; end if;
  if not exists(select from itinit_private.activities where trip_id=p_id and id=p_activity_id) then
    raise exception 'Unknown activity' using errcode='22023'; end if;
  if p_interested then
    insert into itinit_private.activity_interests(trip_id,activity_id,account_id)
      values(p_id,p_activity_id,auth.uid()) on conflict do nothing;
  else
    delete from itinit_private.activity_interests
      where trip_id=p_id and activity_id=p_activity_id and account_id=auth.uid();
  end if;
  return public.itinit_activity_interests(p_id,array[p_activity_id]);
end $$;
revoke all on function public.itinit_set_activity_interest(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.itinit_set_activity_interest(uuid,uuid,boolean) to authenticated;

alter function itinit_private.local_day(timestamptz,text) stable;

commit;
