begin;

-- The app and the database know only today's words and trip format, so nothing translates between them.
drop function public.itinit_load_trip(text,integer),
  public.itinit_load_trips(jsonb,text[],text[],integer),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean,integer),
  public.itinit_assign_traveler(text,integer,text,uuid,integer),
  public.itinit_read_link(text,integer),public.itinit_photos(jsonb);

create function public.itinit_load_trip(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select itinit_private.workspace(t) from itinit_private.trips t
    where t.id=p_id and auth.uid() in (select itinit_private.members(p_id)));
end $$;

create function public.itinit_load_trips(
  p_known jsonb default '{}',p_open text[] default null,p_only text[] default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(case
      when known=t.revision then itinit_private.membership(t) || jsonb_build_object('id',t.id)
      when known between itinit_private.noted_since(t) and t.revision then itinit_private.news(t,known)
      when known is null and t.id<>all(p_open) then itinit_private.membership(t) || jsonb_build_object(
        'unopened',true,'trip',jsonb_build_object('id',t.id,'title',t.title,'destination',t.destination,
          'startDate',t.start_date,'endDate',t.end_date))
      else itinit_private.workspace(t) end order by t.created_at,t.id),'[]')
    from itinit_private.trips t,lateral (select (p_known->>t.id)::integer known) k
    where t.id in (select itinit_private.trips_of(auth.uid())) and (p_only is null or t.id=any(p_only)));
end $$;

create or replace function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if (p_trip->>'id'<>'') is not true then raise exception 'Invalid trip' using errcode='22023'; end if;
  if p_revision is null then t:=itinit_private.create_trip(p_trip);
  else t:=itinit_private.update_trip(p_trip,p_revision);
  end if;
  -- In the same statement as the save, this would still read the trip from before it.
  return itinit_private.workspace(t);
end $$;

create function public.itinit_change_traveler(
  p_id text,p_revision integer,p_action text,p_traveler text,
  p_from text default null,p_trip jsonb default null,p_confirm_bookings boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine text;
  linked uuid;
begin
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.workspace(t);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001'; end if;
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links
    where trip_id=p_id and traveler_id=p_traveler;
  if exists(select from itinit_private.travelers where trip_id=p_id and id=p_traveler)
    is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' and (p_trip->>'id'=p_id and mine is null
    and p_traveler=any(itinit_private.ids(p_trip->'travelers'))
    and jsonb_array_length(p_trip->'travelers')=1+(
      select count(*) from itinit_private.travelers where trip_id=p_id)) is not true then
    raise exception 'Check the new traveler' using errcode='22023'; end if;

  if p_action='create' then t:=itinit_private.update_trip(p_trip,p_revision); end if;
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
      raise exception 'Only the linked account or trip owner can unlink' using errcode='42501'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='42501'; end if;
    if p_trip->>'id' is distinct from p_id or p_trip->'travelers' is distinct from (
      select coalesce(jsonb_agg(r order by n),'[]')
        from itinit_private.list(itinit_private.document(t)->'travelers') with ordinality people(r,n)
        where r->>'id'<>p_traveler) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(p_id,p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
    t:=itinit_private.replace_trip(p_trip);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action not in ('create','delete') then
    t:=itinit_private.raise_revision(p_id);
  end if;
  return itinit_private.workspace(t);
end $$;

create function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if (t.revision=p_revision and exists(
    select from itinit_private.travelers where trip_id=p_id and id=p_traveler)) is not true then
    raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if (p_account in (select itinit_private.members(p_id))) is not true then
    raise exception 'Choose a current trip member' using errcode='42501'; end if;
  delete from itinit_private.traveler_links where trip_id=p_id
    and (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  t:=itinit_private.raise_revision(p_id);
  return itinit_private.workspace(t);
end $$;

create function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'schemaVersion',4,'id',t.id,'title',t.title,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone,
    'activities',itinit_private.public_activities(t.id),
    'modes',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'name',name,'type',type)) order by id),'[]')
      from itinit_private.transport_modes m where trip_id=t.id and exists(select from itinit_private.transport_legs l
        where l.trip_id=t.id and l.mode_id=m.id and l.starts_at is not null)),
    'visits',itinit_private.public_visits(t.id),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'activityId',activity_id,'order',sort,'placement',jsonb_build_object('kind','day','date',day)) order by id),'[]')
      from itinit_private.day_ideas where trip_id=t.id and day is not null),
    'stays',itinit_private.public_stays(t.id),
    'transport',itinit_private.public_transport(t.id),
    'travelers',jsonb_build_array(),'separatePlans',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
    'plans',itinit_private.public_plans(t),
    'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

-- Versions names every photo there is, and photos holds those the caller lacks.
create function public.itinit_photos(p_known jsonb default '{}') returns jsonb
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
      select trip_id,jsonb_object_agg(traveler_id,account_id) people from links group by trip_id) t),'{}'),
    'versions',coalesce((select jsonb_object_agg(account_id,version) from seen),'{}'))
$$;

drop function itinit_private.in_format(jsonb,integer),itinit_private.in_words(jsonb,integer),
  itinit_private.new_words(jsonb),itinit_private.reworded(jsonb,text,jsonb);

revoke all on function public.itinit_load_trip(text),public.itinit_load_trips(jsonb,text[],text[]),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid),
  public.itinit_read_link(text),public.itinit_photos(jsonb) from public,anon,authenticated;
grant execute on function public.itinit_load_trip(text),public.itinit_load_trips(jsonb,text[],text[]),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid),public.itinit_photos(jsonb) to authenticated;
grant execute on function public.itinit_read_link(text) to anon,authenticated;

commit;
