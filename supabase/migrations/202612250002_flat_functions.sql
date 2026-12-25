begin;

-- The app that calls these functions goes live after this migration. The next migration drops the
-- ones that only the app before it calls.

drop function public.itinit_save_trip(jsonb,integer), public.itinit_load_trips(), public.itinit_load_trip(text),
  public.itinit_read_link(text), public.itinit_read_legacy_link(text), public.itinit_join_trip(text),
  public.itinit_invite_editor(text,text), public.itinit_list_editors(text),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid),
  public.itinit_view_link(text), public.itinit_enable_link(text), public.itinit_reset_link(text),
  public.itinit_revoke_link(text),
  itinit_private.save_with_member(jsonb,integer), itinit_private.save_with_links(jsonb,integer),
  itinit_private.save_trip_with_transport(jsonb,integer), itinit_private.save_trip_with_stays(jsonb,integer),
  itinit_private.save_trip_with_splits(jsonb,integer), itinit_private.itinit_save_trip(jsonb,integer),
  itinit_private.itinit_read_parents(text), itinit_private.itinit_read_clock(text),
  itinit_private.itinit_read_plans(text), itinit_private.itinit_read_link(text),
  itinit_private.workspace(itinit_private.trips), itinit_private.workspace_labels(itinit_private.trips),
  itinit_private.workspace_base(itinit_private.trips),
  itinit_private.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  itinit_private.set_link(text,text), itinit_private.add_self(jsonb,uuid,text);

-- Saved trips take the one format that the app and the checks below know.

update itinit_private.agenda_records set data=data-'categoryIds'
  where collection='activities' and data ? 'categoryIds';
update itinit_private.agenda_records set data=jsonb_set(data,'{subcategory}','"Sightseeing"')
  where collection='activities' and data->>'subcategory'='Heritage';
update itinit_private.trips set document=document-'categories'-'blocks';

-- A ride that was saved as "Train to Arashiyama", from its address, becomes a journey by train.
create temporary table rides on commit drop as
  select v.trip_id, v.id, a.id old_mode, a.data->>'subcategory' mode, null::text mode_id,
    trim(a.data->>'address') departs, trim(substring(a.data->>'name' from '(?i) to (.+)$')) arrives
  from itinit_private.agenda_records v
  join itinit_private.trips t on t.id=v.trip_id
  join itinit_private.agenda_records a on a.trip_id=v.trip_id and a.collection='activities'
    and a.id=v.data#>>'{plan,activityId}' and a.data->>'kind'='transport'
  where v.collection='visits' and not v.data ? 'route'
    and coalesce(a.data->>'notes','')='' and coalesce(a.data->>'website','')='';
insert into itinit_private.agenda_records(trip_id,id,collection,data)
  select trip_id,id,'activities',jsonb_build_object('id',id,'tripId',trip_id,'revision',1,'name',mode,
    'kind','transport','subcategory',mode,'regionId',null)
  from (select trip_id,mode,gen_random_uuid()::text id from rides r where not exists(
      select from itinit_private.agenda_records a where a.trip_id=r.trip_id and a.collection='activities'
        and a.data->>'kind'='transport' and lower(a.data->>'name')=lower(r.mode))
    group by trip_id,mode) missing;
update rides r set mode_id=a.id from itinit_private.agenda_records a
  where a.trip_id=r.trip_id and a.collection='activities' and a.data->>'kind'='transport'
    and lower(a.data->>'name')=lower(r.mode);
update itinit_private.agenda_records v set data=v.data || jsonb_build_object(
    'revision',(v.data->>'revision')::integer+1,
    'plan',jsonb_build_object('kind','activity','activityId',r.mode_id),
    'route',jsonb_build_object('from',r.departs,'to',r.arrives),
    'time',jsonb_set(v.data->'time','{start,localZone}',v.data#>'{time,start,zone}'))
  from rides r where v.trip_id=r.trip_id and v.id=r.id;
update itinit_private.trips t set revision=revision+1,
  document=jsonb_set(document,'{journeys}',(document->'journeys') || added.journeys)
  from (select trip_id,jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'tripId',trip_id,'revision',1,
      'legs',jsonb_build_array(jsonb_build_object('id',id)))) journeys from rides group by trip_id) added
  where t.id=added.trip_id;
delete from itinit_private.agenda_records a using rides r
  where a.trip_id=r.trip_id and a.id=r.old_mode and a.id<>r.mode_id;

alter table itinit_private.agenda_records drop constraint agenda_records_collection_check,
  add constraint agenda_records_collection_check
    check (collection in ('activities','dayIdeas','visits','stays','regions'));

-- An editor is an account. A row without one was an invitation by email that nobody accepted.
alter table itinit_private.editors drop constraint editors_pkey, drop constraint editors_trip_id_account_id_key,
  add primary key (trip_id,account_id), drop column email;

alter table itinit_private.trips drop column view_hash, add unique (view_token);
alter table itinit_private.account_settings drop column home_zone, add column skip_parent_warning boolean;

create function itinit_private.list(value jsonb) returns setof jsonb
language sql immutable set search_path='' as $$
  select jsonb_array_elements(case when jsonb_typeof(value)='array' then value else '[]' end)
$$;

create function itinit_private.ids(records jsonb) returns text[]
language sql immutable set search_path='' as $$
  select coalesce(array_agg(r->>'id'),'{}') from itinit_private.list(records) r
$$;

create or replace function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select t.document || (select jsonb_object_agg(k,coalesce((select jsonb_agg(r.data order by r.id)
      from itinit_private.agenda_records r where r.trip_id=t.id and r.collection=k),'[]'))
    from unnest(array['activities','dayIdeas','visits','stays','regions']) k)
$$;

create or replace function itinit_private.members(p_id text) returns setof uuid
language sql stable set search_path='' as $$
  select owner_id from itinit_private.trips where id=p_id
  union select account_id from itinit_private.editors where trip_id=p_id
$$;

-- Everything that changes a trip or its members takes this lock first, so a removed editor can't
-- save after the removal.
create function itinit_private.lock_trip(p_id text) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips;
begin
  select * into t from itinit_private.trips where id=p_id for update;
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip edit access required' using errcode='42501'; end if;
  return t;
end $$;

create function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with links as (
    select l.*,itinit_private.person(l.account_id) person from itinit_private.traveler_links l where trip_id=t.id
  ), mine as (
    select * from links where account_id=auth.uid()
  )
  select jsonb_build_object(
    'trip',itinit_private.document(t),
    'revision',t.revision,
    'role',case when t.owner_id=auth.uid() then 'owner' else 'editor' end,
    'access',jsonb_build_object(
      'linkedIds',(select coalesce(jsonb_agg(traveler_id order by traveler_id),'[]') from links),
      'selfId',(select traveler_id from mine),
      'prompt',not exists(select from mine)
        and exists(select from itinit_private.editors e
          where e.trip_id=t.id and e.account_id=auth.uid() and not e.decided)
        and (select count(*) from links)<jsonb_array_length(t.document->'travelers')),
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

create function public.itinit_load_trips() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(itinit_private.workspace(t) order by t.created_at,t.id),'[]')
    from itinit_private.trips t where t.id in (select itinit_private.trips_of(auth.uid())));
end $$;

create function public.itinit_load_trip(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select itinit_private.workspace(t) from itinit_private.trips t
    where t.id=p_id and auth.uid() in (select itinit_private.members(p_id)));
end $$;

-- The checks of a trip. Each takes the whole document and refuses it, or returns nothing. What a
-- check asks for is written as "is not true", so that a missing value fails it too.

create function itinit_private.check_records(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  lists constant text[]:=array['activities','dayIdeas','visits','stays','regions','travelers','splits',
    'journeys','nightOverrides'];
begin
  if (doc->>'schemaVersion'='2' and trim(doc->>'title')<>''
    and (doc->>'startDate')::date<=(doc->>'endDate')::date) is not true then
    raise exception 'Invalid trip' using errcode='22023'; end if;
  if exists(select from unnest(lists) k where jsonb_typeof(doc->k) is distinct from 'array') then
    raise exception 'Expected record array' using errcode='22023'; end if;
  if exists(select from unnest(lists) k,itinit_private.list(doc->k) r
    where (r->>'tripId'=doc->>'id' and r->>'id'<>'' and (r->>'revision')::integer>=1) is not true) then
    raise exception 'Invalid record identity' using errcode='22023'; end if;
  if exists(select from (
      select r->>'id' id from unnest(lists) k,itinit_private.list(doc->k) r
      union all select p->>'id' from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p
      union all select l->>'id' from itinit_private.list(doc->'journeys') j,itinit_private.list(j->'legs') l
        where l ? 'pending') every group by id having count(*)>1) then
    raise exception 'Duplicate record identity' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'travelers') t where (trim(t->>'name')<>'') is not true) then
    raise exception 'Missing traveler name' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'activities') a where a->>'regionId' is not null
      and not a->>'regionId'=any(itinit_private.ids(doc->'regions')))
    or exists(select from itinit_private.list(doc->'dayIdeas') i
      where (i->>'activityId'=any(itinit_private.ids(doc->'activities'))) is not true) then
    raise exception 'Unknown trip record' using errcode='22023'; end if;
end $$;

create function itinit_private.check_visits(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  activities text[]:=itinit_private.ids(doc->'activities');
  v jsonb;
  members jsonb;
begin
  for v in select itinit_private.list(doc->'visits') loop
    if ((v#>>'{time,start,instant}')::timestamptz<(v#>>'{time,end,instant}')::timestamptz) is not true then
      raise exception 'Invalid time range' using errcode='22023'; end if;
    members:=case v#>>'{plan,kind}' when 'activity' then jsonb_build_array(v#>'{plan,activityId}')
      when 'choice' then v#>'{plan,candidateActivityIds}' end;
    if (jsonb_typeof(members)='array' and jsonb_typeof(v->'bookings')='array') is not true
      or jsonb_array_length(members)=0
      or (v#>>'{plan,primaryActivityId}' is not null and not members ? (v#>>'{plan,primaryActivityId}')) then
      raise exception 'Invalid visit plan' using errcode='22023'; end if;
    if exists(select from jsonb_array_elements_text(members) id where (id=any(activities)) is not true) then
      raise exception 'Unknown activity' using errcode='22023'; end if;
    if exists(select from itinit_private.list(v->'bookings') b
      where (members ? (b->>'activityId')) is not true) then
      raise exception 'Invalid booking' using errcode='22023'; end if;
  end loop;
end $$;

create function itinit_private.check_parents(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  parents text[]:=array(select v->>'id' from itinit_private.list(doc->'visits') v where v->>'holds'='true');
  apart text[]:=array(select jsonb_array_elements_text(p->'visitIds')
    from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p);
begin
  if exists(select from itinit_private.list(doc->'visits') v
      where (v->>'parentId' is not null and not v->>'parentId'=any(parents))
        or (v->>'holds'='true' and (v->>'parentId' is not null or v#>>'{plan,kind}'<>'activity'))
        or ((v->>'holds'='true' or v->>'parentId' is not null)
          and (jsonb_typeof(v->'route')='object' or v->>'id'=any(apart))))
    or exists(select from itinit_private.list(doc->'dayIdeas') i where i#>>'{placement,kind}'='parent'
      and (i#>>'{placement,parentId}'=any(parents)) is not true) then
    raise exception 'Invalid parent activity' using errcode='22023'; end if;
end $$;

create function itinit_private.check_splits(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  travelers text[]:=itinit_private.ids(doc->'travelers');
  split jsonb;
  start_at timestamptz;
  end_at timestamptz;
begin
  for split in select itinit_private.list(doc->'splits') loop
    start_at:=(split#>>'{time,start,instant}')::timestamptz;
    end_at:=(split#>>'{time,end,instant}')::timestamptz;
    if (start_at<end_at and trim(split->>'title')<>'' and jsonb_typeof(split->'paths')='array'
      and coalesce((split#>>'{time,displayDay}')::date,(start_at at time zone (split#>>'{time,start,zone}'))::date)
        between (doc->>'startDate')::date and (doc->>'endDate')::date
      and (end_at at time zone (split#>>'{time,end,zone}'))::date<=(doc->>'endDate')::date+1) is not true
      or jsonb_array_length(split->'paths')<2 then
      raise exception 'Invalid split window or paths' using errcode='22023'; end if;
    if exists(select from itinit_private.list(doc->'splits') other where other->>'id'<>split->>'id'
      and (other#>>'{time,start,instant}')::timestamptz<end_at
      and start_at<(other#>>'{time,end,instant}')::timestamptz) then
      raise exception 'Group splits overlap' using errcode='22023'; end if;
    if exists(select from itinit_private.list(split->'paths') p where (p->>'id'<>'' and trim(p->>'name')<>''
        and jsonb_typeof(p->'travelerIds')='array' and jsonb_typeof(p->'visitIds')='array'
        and jsonb_array_length(p->'travelerIds')>0) is not true)
      or exists(select from itinit_private.list(split->'paths') p
        group by lower(trim(p->>'name')) having count(*)>1) then
      raise exception 'Invalid path' using errcode='22023'; end if;
    if exists(select from itinit_private.list(split->'paths') p,jsonb_array_elements_text(p->'travelerIds') person
      group by person having count(*)>1 or (person=any(travelers)) is not true)
      or (select sum(jsonb_array_length(p->'travelerIds')) from itinit_private.list(split->'paths') p)
        <cardinality(travelers) then
      raise exception 'Invalid traveler assignment' using errcode='22023'; end if;
    if exists(select from itinit_private.list(split->'paths') p
        cross join jsonb_array_elements_text(p->'visitIds') visit_id
        left join itinit_private.list(doc->'visits') v on v->>'id'=visit_id
      where ((v#>>'{time,start,instant}')::timestamptz<end_at and (v#>>'{time,end,instant}')::timestamptz>start_at
        and (coalesce(v#>>'{attendance,crossing}'='true',false)
          or ((v#>>'{time,start,instant}')::timestamptz>=start_at
            and (v#>>'{time,end,instant}')::timestamptz<=end_at))) is not true) then
      raise exception 'Invalid path visit or time' using errcode='22023'; end if;
    perform itinit_private.check_attendance(v->'attendance',p->'travelerIds',travelers)
      from itinit_private.list(split->'paths') p
      join itinit_private.list(doc->'visits') v on (p->'visitIds') ? (v->>'id')
      where v ? 'attendance';
  end loop;
  if exists(select from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p,
    jsonb_array_elements_text(p->'visitIds') visit_id group by visit_id having count(*)>1) then
    raise exception 'Invalid path visit or time' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'visits') v where v ? 'attendance' and not exists(
    select from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p
      where (p->'visitIds') ? (v->>'id'))) then
    raise exception 'Visit attendance outside split' using errcode='22023'; end if;
end $$;

create function itinit_private.check_attendance(attendance jsonb,path_travelers jsonb,travelers text[]) returns void
language plpgsql immutable set search_path='' as $$
begin
  if (jsonb_typeof(attendance->'include')='array' and jsonb_typeof(attendance->'exclude')='array') is not true then
    raise exception 'Invalid visit exceptions' using errcode='22023'; end if;
  if exists(select from jsonb_array_elements_text((attendance->'include') || (attendance->'exclude')) person
    group by person having count(*)>1 or (person=any(travelers)) is not true) then
    raise exception 'Invalid visit attendee' using errcode='22023'; end if;
  if jsonb_array_length(attendance->'include')=0 and not exists(
    select from jsonb_array_elements_text(path_travelers) person where not (attendance->'exclude') ? person) then
    raise exception 'Empty attendance' using errcode='22023'; end if;
end $$;

-- Whether a stay or a leg names some of the travelers, each once. One that names nobody is for everyone.
create function itinit_private.names_travelers(record jsonb,doc jsonb) returns boolean
language sql immutable set search_path='' as $$
  select case when not record ? 'travelerIds' then true
    when jsonb_typeof(record->'travelerIds') is distinct from 'array' then false
    else (select count(*)>0 and count(*)=count(distinct person)
        and bool_and(coalesce(person=any(itinit_private.ids(doc->'travelers')),false))
      from jsonb_array_elements_text(record->'travelerIds') person) end
$$;

create function itinit_private.check_stays(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  hotels text[]:=array(select a->>'id' from itinit_private.list(doc->'activities') a where a->>'kind'='hotel');
  stay jsonb;
  candidates text[];
begin
  for stay in select itinit_private.list(doc->'stays') loop
    candidates:=array(select o->>'activityId' from itinit_private.list(
      coalesce(stay->'options',jsonb_build_array(stay))) o);
    if (stay->>'activityId'=any(candidates) and candidates<@hotels
        and cardinality(candidates)=(select count(distinct id) from unnest(candidates) id)
        and (stay->>'comparing' is distinct from 'true' or cardinality(candidates)>1)
        and jsonb_typeof(stay->'bookings')='array'
        and (stay->>'checkIn')::date<(stay->>'checkOut')::date
        and (stay->>'checkIn')::date>=(doc->>'startDate')::date
        and (stay->>'checkOut')::date<=(doc->>'endDate')::date+1) is not true
      or exists(select from itinit_private.list(stay->'bookings') b
        where (b->>'activityId'=any(candidates)) is not true) then
      raise exception 'Invalid stay or hotel reference' using errcode='22023'; end if;
    if not itinit_private.names_travelers(stay,doc) then
      raise exception 'Invalid stay guests' using errcode='22023'; end if;
  end loop;
  if exists(select from itinit_private.list(doc->'nightOverrides') n
      where (n->>'status' in ('No accommodation needed','Needs accommodation','In transit')
        and (n->>'day')::date between (doc->>'startDate')::date and (doc->>'endDate')::date
        and (not n ? 'travelerId' or n->>'travelerId'=any(itinit_private.ids(doc->'travelers')))) is not true)
    or exists(select from itinit_private.list(doc->'nightOverrides') n
      group by n->>'day',n->>'travelerId' having count(*)>1) then
    raise exception 'Invalid overnight override' using errcode='22023'; end if;
end $$;

-- A leg without times has a window: the local days it leaves and arrives, which can last 23 or 25
-- hours. This returns the earliest it can arrive.
create function itinit_private.pending_arrival(pending jsonb,previous timestamptz) returns timestamptz
language plpgsql immutable set search_path='' as $$
declare
  leaves timestamp:=(pending->>'date')::date;
  arrives timestamp:=(pending->>'arrivalDate')::date;
  departure timestamptz:=greatest(previous,leaves at time zone (pending->>'departureZone'));
  arrival timestamptz:=greatest(departure+interval '1 minute',arrives at time zone (pending->>'arrivalZone'));
begin
  if departure>=(leaves+interval '1 day') at time zone (pending->>'departureZone')
    or arrival>=(arrives+interval '1 day') at time zone (pending->>'arrivalZone') then
    raise exception 'Impossible journey dates' using errcode='22023'; end if;
  return arrival;
end $$;

create function itinit_private.check_journeys(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  journey jsonb;
  leg jsonb;
  pending jsonb;
  visit jsonb;
  route jsonb;
  mode jsonb;
  arrival timestamptz;
begin
  if exists(select from itinit_private.list(doc->'journeys') x,itinit_private.list(x->'legs') l
    group by l->>'id' having count(*)>1 or (l->>'id'<>'') is not true) then
    raise exception 'Duplicate or missing leg' using errcode='22023'; end if;
  for journey in select itinit_private.list(doc->'journeys') loop
    if not exists(select from itinit_private.list(journey->'legs')) then
      raise exception 'Invalid journey' using errcode='22023'; end if;
    arrival:=null;
    for leg in select itinit_private.list(journey->'legs') loop
      if not itinit_private.names_travelers(leg,doc) then
        raise exception 'Invalid leg passengers' using errcode='22023'; end if;
      pending:=leg->'pending';
      select v into visit from itinit_private.list(doc->'visits') v where pending is null and v->>'id'=leg->>'id';
      route:=coalesce(pending,visit)->'route';
      select a into mode from itinit_private.list(doc->'activities') a where a->>'kind'='transport'
        and a->>'id'=coalesce(pending->>'activityId',visit#>>'{plan,activityId}');
      if mode is null then raise exception 'Unknown transport mode' using errcode='22023'; end if;
      if (trim(route->>'from')<>'' and trim(route->>'to')<>'') is not true then
        raise exception 'Invalid transport route' using errcode='22023'; end if;
      if pending is not null then
        if ((pending->>'date')::date between (doc->>'startDate')::date and (doc->>'endDate')::date
          and (pending->>'arrivalDate')::date between (doc->>'startDate')::date
            and (doc->>'endDate')::date+case when mode->>'subcategory'='Flight' then 0 else 1 end
          and pending->>'departureZone'<>'' and pending->>'arrivalZone'<>''
          and (not pending ? 'booking' or pending#>>'{booking,activityId}'=mode->>'id')) is not true then
          raise exception 'Invalid untimed leg' using errcode='22023'; end if;
        arrival:=itinit_private.pending_arrival(pending,arrival);
      else
        if exists(select from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p
          where (p->'visitIds') ? (leg->>'id')) then
          raise exception 'Invalid transport visit' using errcode='22023'; end if;
        if (visit#>>'{time,start,instant}')::timestamptz<arrival then
          raise exception 'Connection leaves before arrival' using errcode='22023'; end if;
        arrival:=(visit#>>'{time,end,instant}')::timestamptz;
      end if;
    end loop;
  end loop;
end $$;

create function itinit_private.check_trip(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_records(doc);
  perform itinit_private.check_visits(doc);
  perform itinit_private.check_splits(doc);
  perform itinit_private.check_parents(doc);
  perform itinit_private.check_stays(doc);
  perform itinit_private.check_journeys(doc);
end $$;

-- Fields that aren't named here, such as the lists of an older app, aren't saved.
create function itinit_private.trip_fields(doc jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_object_agg(key,value) from jsonb_each(doc) where key in ('id','schemaVersion','title',
    'destination','startDate','endDate','timeZone','travelers','splits','journeys','nightOverrides')
$$;

create function itinit_private.write_records(doc jsonb) returns void
language plpgsql set search_path='' as $$
begin
  delete from itinit_private.agenda_records a where a.trip_id=doc->>'id'
    and not a.id=any(itinit_private.ids(doc->a.collection));
  insert into itinit_private.agenda_records as a(trip_id,id,collection,data)
    select doc->>'id',r->>'id',k,r
    from unnest(array['activities','dayIdeas','visits','stays','regions']) k,itinit_private.list(doc->k) r
    on conflict(trip_id,id) do update set data=excluded.data where a.data is distinct from excluded.data;
end $$;

-- Only for a trip that the caller has locked.
create function itinit_private.replace_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.check_trip(doc);
  update itinit_private.trips set revision=revision+1,document=itinit_private.trip_fields(doc)
    where id=doc->>'id' returning * into strict t;
  perform itinit_private.write_records(doc);
  return t;
end $$;

-- Joining the roster changes only the first path of each split. Bookings and legs that name people
-- stay as they are.
create function itinit_private.add_traveler(doc jsonb,who uuid,key text) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  person jsonb:=itinit_private.person(who);
  taken text[]:=array(select lower(trim(r->>'name')) from itinit_private.list(doc->'travelers') r);
  base text:=person->>'name';
  label text;
  suffix integer:=1;
begin
  if lower(base)=any(taken) and person->>'last'<>'' then
    base:=base || ' ' || upper(left(person->>'last',1)) || '.';
  end if;
  label:=base;
  while lower(label)=any(taken) loop
    suffix:=suffix+1;
    label:=base || ' ' || suffix;
  end loop;
  return doc || jsonb_build_object(
    'travelers',coalesce(doc->'travelers','[]') || jsonb_build_object(
      'id',key,'tripId',doc->>'id','revision',1,'name',label),
    'splits',(select coalesce(jsonb_agg(jsonb_set(s,'{paths,0,travelerIds}',
        (s#>'{paths,0,travelerIds}') || to_jsonb(key))
        || jsonb_build_object('revision',(s->>'revision')::integer+1) order by n),'[]')
      from itinit_private.list(doc->'splits') with ordinality x(s,n)));
end $$;

create function itinit_private.create_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  who uuid:=auth.uid();
  key text:='member-' || who;
  t itinit_private.trips;
begin
  if not key=any(itinit_private.ids(doc->'travelers')) then
    doc:=itinit_private.add_traveler(doc,who,key); end if;
  perform itinit_private.check_trip(doc);
  insert into itinit_private.trips(id,owner_id,document) values(doc->>'id',who,itinit_private.trip_fields(doc))
    on conflict do nothing returning * into t;
  if not found then raise exception 'Trip changed' using errcode='40001'; end if;
  perform itinit_private.write_records(doc);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(t.id,key,who);
  return t;
end $$;

-- A save that isn't from Manage travelers can't delete, rename or bring back a traveler.
create function itinit_private.update_trip(doc jsonb,p_revision integer) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips:=itinit_private.lock_trip(doc->>'id');
begin
  if t.revision<>p_revision then raise exception 'Trip changed' using errcode='40001'; end if;
  if exists(select from itinit_private.list(t.document->'travelers') old where not exists(
      select from itinit_private.list(doc->'travelers') r where r=old))
    or exists(select from itinit_private.removed_travelers d where d.trip_id=t.id
      and d.traveler_id=any(itinit_private.ids(doc->'travelers'))) then
    raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;
  return itinit_private.replace_trip(doc);
end $$;

create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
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
  if (p_traveler=any(itinit_private.ids(t.document->'travelers'))) is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' and (p_trip->>'id'=p_id and mine is null
    and p_traveler=any(itinit_private.ids(p_trip->'travelers'))
    and jsonb_array_length(p_trip->'travelers')=jsonb_array_length(t.document->'travelers')+1) is not true then
    raise exception 'Check the new traveler' using errcode='22023'; end if;

  if p_action in ('claim','create','switch') then
    if linked is not null or mine is distinct from p_from
      or (p_action='switch') is distinct from (mine is not null) then
      raise exception 'Traveler link changed' using errcode='40001'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and account_id=who;
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,custom_name)
      values(p_id,p_traveler,who,p_action='create' and exists(
        select from itinit_private.list(p_trip->'travelers') r where r->>'id'=p_traveler
          and r->>'name'<>itinit_private.person(who)->>'name'));
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
  elsif p_action='unlink' then
    if linked is null then raise exception 'Traveler link changed' using errcode='40001'; end if;
    if who not in (linked,t.owner_id) then
      raise exception 'Only the linked account or trip owner can unlink' using errcode='42501'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='42501'; end if;
    if p_trip->>'id' is distinct from p_id or p_trip->'travelers' is distinct from (
      select coalesce(jsonb_agg(r order by n),'[]') from itinit_private.list(t.document->'travelers')
        with ordinality people(r,n) where r->>'id'<>p_traveler) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(itinit_private.document(t),p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action='create' then t:=itinit_private.update_trip(p_trip,p_revision);
  elsif p_action='delete' then t:=itinit_private.replace_trip(p_trip);
  else update itinit_private.trips set revision=revision+1 where id=p_id returning * into t;
  end if;
  return itinit_private.workspace(t);
end $$;

create function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if (t.revision=p_revision and p_traveler=any(itinit_private.ids(t.document->'travelers'))) is not true then
    raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if (p_account in (select itinit_private.members(p_id))) is not true then
    raise exception 'Choose a current trip member' using errcode='42501'; end if;
  delete from itinit_private.traveler_links where trip_id=p_id
    and (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  update itinit_private.trips set revision=revision+1 where id=p_id returning * into t;
  return itinit_private.workspace(t);
end $$;

-- Somebody who joins picks one of the travelers without an account. With none left, they become a
-- new traveler at once.
create function public.itinit_join_trip(p_token text) returns text
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips;
  added text:=gen_random_uuid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into t from itinit_private.trips where invite_token=p_token for update;
  if not found then
    raise exception 'This invite link no longer works. Ask for a new one.' using errcode='22023'; end if;
  if who in (select itinit_private.members(t.id)) then return t.id; end if;
  if exists(select from unnest(itinit_private.ids(t.document->'travelers')) id where not exists(
    select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=id)) then
    insert into itinit_private.editors(trip_id,account_id) values(t.id,who);
  else
    insert into itinit_private.editors(trip_id,account_id,decided) values(t.id,who,true);
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,automatic)
      values(t.id,added,who,true);
    update itinit_private.trips set revision=revision+1,
      document=itinit_private.add_traveler(t.document,who,added) where id=t.id;
  end if;
  return t.id;
end $$;

-- Somebody who is removed may still have the invite link, so a working one is replaced in the same
-- step. A link that is off stays off.
create function public.itinit_remove_editor(p_id text,p_account uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.editors where trip_id=p_id and account_id=p_account;
  if found and public.itinit_invite_link(p_id) is not null then
    perform public.itinit_change_invite_link(p_id,'reset');
  end if;
end $$;

create or replace function itinit_private.signal_editor() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    perform itinit_private.signal(m,'trip',new.trip_id,null) from itinit_private.members(new.trip_id) m;
  elsif exists(select from itinit_private.trips where id=old.trip_id) then
    perform itinit_private.signal(m,'trip',old.trip_id,null)
      from (select old.account_id m union select itinit_private.members(old.trip_id)) people;
  end if;
  return null;
end $$;
drop trigger signal_editor on itinit_private.editors;
create trigger signal_editor after insert or delete on itinit_private.editors
  for each row execute function itinit_private.signal_editor();

create or replace function public.itinit_delete_account(p_heirs jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t record;
  heir uuid;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  for t in select id,owner_id from itinit_private.trips
    where id in (select itinit_private.trips_of(who)) order by id for update
  loop
    if t.owner_id<>who then
      delete from itinit_private.editors where trip_id=t.id and account_id=who;
    elsif exists(select from itinit_private.editors where trip_id=t.id) then
      select account_id into heir from itinit_private.editors
        where trip_id=t.id and account_id::text=p_heirs->>t.id;
      if not found then
        raise exception 'Someone joined or left one of your trips. Choose again who takes it over.'
          using errcode='40001'; end if;
      update itinit_private.trips set owner_id=heir,revision=revision+1 where id=t.id;
      delete from itinit_private.editors where trip_id=t.id and account_id=heir;
    end if;
  end loop;
  delete from auth.users where id=who;
end $$;

-- 'create' keeps a link that already exists. Only 'reset' replaces it, and 'off' stops it.
create function itinit_private.next_token(current_token text,p_change text) returns text
language plpgsql volatile set search_path='' as $$
begin
  if (p_change in ('create','reset','off')) is not true then
    raise exception 'Unknown change' using errcode='22023'; end if;
  if p_change='off' then return null; end if;
  if p_change='create' and current_token is not null then return current_token; end if;
  return replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
end $$;

create or replace function public.itinit_change_invite_link(p_id text,p_change text) returns text
language plpgsql security definer set search_path='' as $$
declare token text;
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set invite_token=itinit_private.next_token(invite_token,p_change)
    where id=p_id returning invite_token into token;
  return token;
end $$;

create function public.itinit_change_view_link(p_id text,p_change text) returns text
language plpgsql security definer set search_path='' as $$
declare token text;
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set view_token=itinit_private.next_token(view_token,p_change)
    where id=p_id returning view_token into token;
  return token;
end $$;

create function public.itinit_view_link(p_id text) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select view_token from itinit_private.trips where id=p_id);
end $$;

-- What anyone with a view link can read. Every field is named here, so that a new private one stays
-- private. What isn't decided shows its label or the number of options, and separate plans show
-- groups of visits without names.
create function itinit_private.public_visits(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,'time',data->'time',
      'plan',jsonb_build_object('kind','activity','activityId',coalesce(data#>>'{plan,activityId}',
        data#>>'{plan,primaryActivityId}','public-choice-'||id)),'bookings',jsonb_build_array())
    || jsonb_strip_nulls(jsonb_build_object('holds',data->'holds','parentId',data->'parentId',
      'route',case when data ? 'route' then jsonb_build_object('from',data#>'{route,from}',
        'to',data#>'{route,to}') end)) order by id),'[]')
  from itinit_private.agenda_records where trip_id=trip_key and collection='visits'
$$;

create function itinit_private.public_activities(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  with r as (
    select id,collection,data from itinit_private.agenda_records where trip_id=trip_key
  ), shown as (
    select coalesce(data#>>'{plan,activityId}',data#>>'{plan,primaryActivityId}') id from r where collection='visits'
    union select data->>'activityId' from r where collection='dayIdeas' and data#>>'{placement,kind}'='day'
    union select data->>'activityId' from r where collection='stays' and data->>'comparing' is distinct from 'true'
  ), activities as (
    select id,data->>'name' name,data->>'kind' kind,jsonb_strip_nulls(jsonb_build_object(
      'address',data->'address','subcategory',data->'subcategory','itineraryOnly',data->'itineraryOnly')) more
      from r where collection='activities' and id in (select id from shown)
    union all select 'public-choice-'||id,data#>>'{plan,label}','activity','{}' from r
      where collection='visits' and data#>>'{plan,kind}'='choice' and data#>>'{plan,primaryActivityId}' is null
    union all select 'public-stay-'||id,'Comparing · '||jsonb_array_length(data->'options')||' options','hotel','{}'
      from r where collection='stays' and data->>'comparing'='true'
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,'name',name,'kind',kind,
    'regionId',null) || more order by id),'[]') from activities
$$;

create function itinit_private.public_plans(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with split as (
    select s,sort from itinit_private.list(t.document->'splits') with ordinality x(s,sort)
  ), path as (
    select sort,p,place from split,itinit_private.list(s->'paths') with ordinality x(p,place)
  ), hosted as (
    select sort,p->>'id' host,a.id,a.data->'attendance' attendance from path
      join itinit_private.agenda_records a on a.trip_id=t.id and a.collection='visits' and (p->'visitIds') ? a.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('time',s->'time','groups',(
    select jsonb_agg((select coalesce(jsonb_agg(h.id order by h.id),'[]') from hosted h
      where h.sort=split.sort and exists(select from jsonb_array_elements_text(p->'travelerIds') person
        where (h.host=p->>'id' and not coalesce((h.attendance->'exclude') ? person,false))
          or (h.attendance->'include') ? person)) order by place)
      from path where path.sort=split.sort)) order by sort),'[]') from split
$$;

create function itinit_private.public_legs(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg((select jsonb_agg(jsonb_build_object('id',l->>'id',
      'counts',coalesce(not l ? 'travelerIds' or (l->'travelerIds') ? itinit_private.clock_traveler(t),false))
      || case when l ? 'pending' then jsonb_build_object('pending',jsonb_build_object(
        'arrivalDate',l#>'{pending,arrivalDate}','from',l#>'{pending,departureZone}',
        'zone',l#>'{pending,arrivalZone}','flight',exists(select from itinit_private.agenda_records a
          where a.trip_id=t.id and a.id=l#>>'{pending,activityId}' and a.data->>'subcategory'='Flight')))
      else '{}' end order by leg)
    from itinit_private.list(j->'legs') with ordinality ls(l,leg)) order by journey),'[]')
  from itinit_private.list(t.document->'journeys') with ordinality js(j,journey)
$$;

create function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'schemaVersion',2,'id',t.id,'title',t.document->'title','destination',t.document->'destination',
    'startDate',t.document->'startDate','endDate',t.document->'endDate','timeZone',t.document->'timeZone',
    'activities',itinit_private.public_activities(t.id),
    'visits',itinit_private.public_visits(t.id),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'activityId',data->'activityId','order',data->'order','placement',data->'placement') order by id),'[]')
      from itinit_private.agenda_records where trip_id=t.id and collection='dayIdeas'
        and data#>>'{placement,kind}'='day'),
    'stays',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'activityId',case when data->>'comparing'='true' then 'public-stay-'||id else data->>'activityId' end,
        'checkIn',data->'checkIn','checkOut',data->'checkOut','bookings',jsonb_build_array()) order by id),'[]')
      from itinit_private.agenda_records where trip_id=t.id and collection='stays'),
    'regions',jsonb_build_array(),'travelers',jsonb_build_array(),'splits',jsonb_build_array(),
    'journeys',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
    'plans',itinit_private.public_plans(t),
    'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

create or replace function public.itinit_activity_interests(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('activityId',i.activity_id,'userId',i.account_id,
      'name',left(trim(person->>'name' || ' ' || (person->>'last')),80)) order by i.activity_id,i.account_id),'[]')
    from itinit_private.activity_interests i,itinit_private.person(i.account_id) person
    where i.trip_id=p_id and i.account_id in (select itinit_private.members(p_id)));
end $$;

create or replace function public.itinit_set_activity_interest(p_id text,p_activity_id text,p_interested boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.lock_trip(p_id);
  if p_interested is null then raise exception 'Interest status required' using errcode='22023'; end if;
  if not exists(select from itinit_private.agenda_records
    where trip_id=p_id and id=p_activity_id and collection='activities') then
    raise exception 'Unknown activity' using errcode='22023'; end if;
  if p_interested then
    insert into itinit_private.activity_interests(trip_id,activity_id,account_id)
      values(p_id,p_activity_id,auth.uid()) on conflict do nothing;
  else
    delete from itinit_private.activity_interests
      where trip_id=p_id and activity_id=p_activity_id and account_id=auth.uid();
  end if;
  return public.itinit_activity_interests(p_id);
end $$;

create or replace function public.itinit_account_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_strip_nulls(jsonb_build_object('design',design,'dark',dark,
    'illustration',illustration,'homeAirport',home_airport,'skipParentWarning',skip_parent_warning))
    from itinit_private.account_settings where account_id=auth.uid()),'{}')
$$;

create or replace function public.itinit_save_settings(p_settings jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then
    raise exception 'Check these settings' using errcode='22023'; end if;
  insert into itinit_private.account_settings(account_id) values(who) on conflict do nothing;
  update itinit_private.account_settings set
    design=case when p_settings ? 'design' then p_settings->>'design' else design end,
    dark=case when p_settings ? 'dark' then (p_settings->>'dark')::boolean else dark end,
    illustration=case when p_settings ? 'illustration'
      then (p_settings->>'illustration')::boolean else illustration end,
    home_airport=case when p_settings ? 'homeAirport'
      then nullif(p_settings->>'homeAirport','') else home_airport end,
    skip_parent_warning=case when p_settings ? 'skipParentWarning'
      then (p_settings->>'skipParentWarning')::boolean else skip_parent_warning end
    where account_id=who;
  return public.itinit_account_settings();
end $$;

-- What the app before this migration still calls.

create function public.itinit_enable_link(p_id text) returns text
language sql security definer set search_path='' as $$ select public.itinit_change_view_link(p_id,'create') $$;
create function public.itinit_reset_link(p_id text) returns text
language sql security definer set search_path='' as $$ select public.itinit_change_view_link(p_id,'reset') $$;
create function public.itinit_revoke_link(p_id text) returns text
language sql security definer set search_path='' as $$ select public.itinit_change_view_link(p_id,'off') $$;
create function public.itinit_list_editors(p_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select coalesce(jsonb_agg(jsonb_build_object('email',u.email,'accepted',true) order by u.email),'[]')
    from itinit_private.editors e join auth.users u on u.id=e.account_id where e.trip_id=p_id);
end $$;
drop function public.itinit_remove_editor(text,text);
create function public.itinit_remove_editor(p_id text,p_email text) returns void
language sql security definer set search_path='' as $$
  select public.itinit_remove_editor(p_id,(select id from auth.users where lower(email)=lower(trim(p_email))))
$$;

do $$
declare
  t itinit_private.trips;
  f regprocedure;
begin
  for t in select * from itinit_private.trips loop
    perform itinit_private.check_trip(itinit_private.document(t));
  end loop;
  for f in select oid::regprocedure from pg_proc
    where pronamespace='itinit_private'::regnamespace
      or (pronamespace='public'::regnamespace and proname like 'itinit\_%') loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
  end loop;
  for f in select oid::regprocedure from pg_proc
    where pronamespace='public'::regnamespace and proname like 'itinit\_%' loop
    execute format('grant execute on function %s to authenticated',f);
  end loop;
end $$;
grant execute on function public.itinit_read_link(text),public.itinit_invitation(text) to anon;

commit;
