begin;

-- Trip format 3. The app before it can neither open nor save a trip after this, and the app after it
-- can't save one before this, so apply it right before that app goes live.

-- A visit names its separate plan, so that adding one to a plan leaves the other plans as they were.
update itinit_private.agenda_records r set data=r.data || jsonb_build_object('pathId',p->>'id')
  from itinit_private.trips t,jsonb_array_elements(t.document->'splits') s,jsonb_array_elements(s->'paths') p
  where r.trip_id=t.id and r.collection='visits' and (p->'visitIds') ? r.id;
update itinit_private.trips set document=jsonb_set(document,'{splits}',(
    select jsonb_agg(jsonb_set(s,'{paths}',(select jsonb_agg(p-'visitIds' order by place)
        from jsonb_array_elements(s->'paths') with ordinality x(p,place))) order by sort)
      from jsonb_array_elements(document->'splits') with ordinality y(s,sort)))
  where jsonb_array_length(document->'splits')>0;

-- An activity holds the name of its region.
update itinit_private.agenda_records a set data=a.data || jsonb_build_object('region',trim(r.data->>'name'))
  from itinit_private.agenda_records r
  where a.collection='activities' and r.collection='regions' and r.trip_id=a.trip_id and r.id=a.data->>'regionId';
update itinit_private.agenda_records set data=data-'regionId' where collection='activities';
delete from itinit_private.agenda_records where collection='regions';
alter table itinit_private.agenda_records drop constraint agenda_records_collection_check,
  add constraint agenda_records_collection_check check (collection in ('activities','dayIdeas','visits','stays'));

-- The original times of a flight stay on its booking only.
update itinit_private.agenda_records v set data=(v.data-'flightTime') || jsonb_build_object(
    'time',case when v.data#>'{time,start}' ? 'localZone' then v.data->'time'
      else jsonb_set(v.data->'time','{start,localZone}',v.data#>'{flightTime,start,zone}') end,
    'bookings',(select coalesce(jsonb_agg(jsonb_build_object('ticketTime',v.data->'flightTime') || b order by n),'[]')
      from jsonb_array_elements(v.data->'bookings') with ordinality x(b,n)))
  where v.collection='visits' and v.data ? 'flightTime';

update itinit_private.trips set document=document || '{"schemaVersion":3}';

create or replace function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select t.document || (select jsonb_object_agg(k,coalesce((select jsonb_agg(r.data order by r.id)
      from itinit_private.agenda_records r where r.trip_id=t.id and r.collection=k),'[]'))
    from unnest(array['activities','dayIdeas','visits','stays']) k)
$$;

create or replace function itinit_private.check_records(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  lists constant text[]:=array['activities','dayIdeas','visits','stays','travelers','splits','journeys',
    'nightOverrides'];
begin
  if doc->>'schemaVersion' is distinct from '3' then
    raise exception 'ItinIt was updated. Reload the page, then make this change again.'
      using errcode='22023'; end if;
  if length(doc::text)>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;
  if (trim(doc->>'title')<>''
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
  if exists(select from itinit_private.list(doc->'dayIdeas') i
      where (i->>'activityId'=any(itinit_private.ids(doc->'activities'))) is not true) then
    raise exception 'Unknown trip record' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_activities(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  if exists(select from itinit_private.list(doc->'activities') a
      where (trim(a->>'name')<>'' and a->>'kind' in ('activity','food','transport','hotel')
        and (not a ? 'suggestedDuration' or (a->>'suggestedDuration')::integer between 1 and 1439)
        and (not a ? 'region' or trim(a->>'region')<>'')) is not true) then
    raise exception 'Invalid activity' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'dayIdeas') i where (case i#>>'{placement,kind}'
      when 'day' then (i#>>'{placement,date}')::date between (doc->>'startDate')::date and (doc->>'endDate')::date
      when 'parent' then true end) is not true) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_zones(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_zone(zone) from (
    select doc->>'timeZone' zone
    union select e->>k from itinit_private.list(doc->'visits') v
      cross join lateral (
        select v->'time' r union all select b->'ticketTime' from itinit_private.list(v->'bookings') b) ranges
      cross join lateral (values (r->'start'),(r->'end')) ends(e)
      cross join (values ('zone'),('localZone')) keys(k)
      where jsonb_typeof(r)='object' and (k='zone' or e ? k)
    union select s#>>array['time',k,'zone'] from itinit_private.list(doc->'splits') s,
      (values ('start'),('end')) ends(k)
    union select l#>>array['pending',k] from itinit_private.list(doc->'journeys') j,
      itinit_private.list(j->'legs') l,(values ('departureZone'),('arrivalZone')) keys(k)
      where l ? 'pending') zones;
end $$;

create or replace function itinit_private.check_visit_days(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  first_day date:=(doc->>'startDate')::date;
  last_day date:=(doc->>'endDate')::date;
  flights text[]:=array(select a->>'id' from itinit_private.list(doc->'activities') a
    where a->>'kind'='transport' and a->>'subcategory'='Flight');
  modes text[]:=array(select a->>'id' from itinit_private.list(doc->'activities') a where a->>'kind'='transport');
  v jsonb;
  ends_on date;
begin
  for v in select itinit_private.list(doc->'visits') loop
    if (v ? 'route') is distinct from
        (v#>>'{plan,kind}'='activity' and v#>>'{plan,activityId}'=any(modes)) then
      raise exception 'Invalid transport route' using errcode='22023'; end if;
    if v#>>'{plan,kind}'='choice' and (trim(v#>>'{plan,label}')<>''
        and jsonb_array_length(v#>'{plan,candidateActivityIds}')=(select count(distinct id)
          from jsonb_array_elements_text(v#>'{plan,candidateActivityIds}') id)) is not true then
      raise exception 'Invalid visit plan' using errcode='22023'; end if;
    ends_on:=itinit_private.local_day(v#>'{time,end}');
    if ((case when v ? 'route' and v#>'{time,start}' ? 'localZone'
          then itinit_private.local_day(v#>'{time,start}',v#>>'{time,start,localZone}')
          else coalesce((v#>>'{time,displayDay}')::date,itinit_private.local_day(v#>'{time,start}')) end)
        between first_day and last_day) is not true
      or (v ? 'route' and not ends_on between first_day and last_day+1)
      or (v ? 'route' and v#>>'{plan,activityId}'=any(flights) and not ends_on between first_day and last_day)
      or (ends_on>last_day+1 and exists(select from itinit_private.list(v->'bookings') b
        where b ? 'ticketTime')) then
      raise exception 'Visit outside the trip' using errcode='22023'; end if;
  end loop;
  if exists(select from itinit_private.list(doc->'stays') s,itinit_private.list(s->'bookings') b
    group by s->>'id',b->>'activityId' having count(*)>1) then
    raise exception 'Two bookings for one hotel' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_parents(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  parents text[]:=array(select v->>'id' from itinit_private.list(doc->'visits') v where v->>'holds'='true');
begin
  if exists(select from itinit_private.list(doc->'visits') v
      where (v->>'parentId' is not null and not v->>'parentId'=any(parents))
        or (v->>'holds'='true' and (v->>'parentId' is not null or v#>>'{plan,kind}'<>'activity'))
        or ((v->>'holds'='true' or v->>'parentId' is not null)
          and (jsonb_typeof(v->'route')='object' or v ? 'pathId')))
    or exists(select from itinit_private.list(doc->'dayIdeas') i where i#>>'{placement,kind}'='parent'
      and (i#>>'{placement,parentId}'=any(parents)) is not true) then
    raise exception 'Invalid parent activity' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_splits(doc jsonb) returns void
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
        and jsonb_typeof(p->'travelerIds')='array'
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
        join itinit_private.list(doc->'visits') v on v->>'pathId'=p->>'id'
      where ((v#>>'{time,start,instant}')::timestamptz<end_at and (v#>>'{time,end,instant}')::timestamptz>start_at
        and (coalesce(v#>>'{attendance,crossing}'='true',false)
          or ((v#>>'{time,start,instant}')::timestamptz>=start_at
            and (v#>>'{time,end,instant}')::timestamptz<=end_at))) is not true) then
      raise exception 'Invalid path visit or time' using errcode='22023'; end if;
    perform itinit_private.check_attendance(v->'attendance',p->'travelerIds',travelers)
      from itinit_private.list(split->'paths') p
      join itinit_private.list(doc->'visits') v on v->>'pathId'=p->>'id'
      where v ? 'attendance';
  end loop;
  if exists(select from itinit_private.list(doc->'visits') v where v ? 'pathId' and not exists(
    select from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p
      where p->>'id'=v->>'pathId')) then
    raise exception 'Invalid path visit or time' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'visits') v where v ? 'attendance' and not v ? 'pathId') then
    raise exception 'Visit attendance outside split' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_journeys(doc jsonb) returns void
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
        if visit ? 'pathId' then
          raise exception 'Invalid transport visit' using errcode='22023'; end if;
        if (visit#>>'{time,start,instant}')::timestamptz<arrival then
          raise exception 'Connection leaves before arrival' using errcode='22023'; end if;
        arrival:=(visit#>>'{time,end,instant}')::timestamptz;
      end if;
    end loop;
  end loop;
end $$;

create or replace function itinit_private.has_booking(doc jsonb, person text) returns boolean
language sql immutable set search_path='' as $$
  with legs as (
    select l from jsonb_array_elements(doc->'journeys') j, jsonb_array_elements(j->'legs') l
  ), hosts as (
    select p from jsonb_array_elements(doc->'splits') s, jsonb_array_elements(s->'paths') p
  )
  select exists(select from jsonb_array_elements(doc->'stays') s
    where jsonb_array_length(s->'bookings')>0 and (not s ? 'travelerIds' or (s->'travelerIds') ? person))
  or exists(select from legs where (l->'pending') ? 'booking'
    and (not l ? 'travelerIds' or (l->'travelerIds') ? person))
  or exists(select from jsonb_array_elements(doc->'visits') v
    left join legs on l->>'id'=v->>'id'
    left join hosts on p->>'id'=v->>'pathId'
    where jsonb_array_length(v->'bookings')>0 and case
      when p is not null then coalesce((v#>'{attendance,include}') ? person,false)
        or ((p->'travelerIds') ? person and not coalesce((v#>'{attendance,exclude}') ? person,false))
      when l ? 'travelerIds' then (l->'travelerIds') ? person
      else true end)
$$;

create or replace function itinit_private.write_records(doc jsonb) returns void
language plpgsql set search_path='' as $$
begin
  delete from itinit_private.agenda_records a where a.trip_id=doc->>'id'
    and not a.id=any(itinit_private.ids(doc->a.collection));
  insert into itinit_private.agenda_records as a(trip_id,id,collection,data)
    select doc->>'id',r->>'id',k,r
    from unnest(array['activities','dayIdeas','visits','stays']) k,itinit_private.list(doc->k) r
    on conflict(trip_id,id) do update set data=excluded.data where a.data is distinct from excluded.data;
end $$;

create or replace function itinit_private.public_activities(trip_key text) returns jsonb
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
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,'name',name,'kind',kind)
    || more order by id),'[]') from activities
$$;

create or replace function itinit_private.public_plans(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with split as (
    select s,sort from itinit_private.list(t.document->'splits') with ordinality x(s,sort)
  ), path as (
    select sort,p,place from split,itinit_private.list(s->'paths') with ordinality x(p,place)
  ), hosted as (
    select sort,p->>'id' host,a.id,a.data->'attendance' attendance from path
      join itinit_private.agenda_records a on a.trip_id=t.id and a.collection='visits'
        and a.data->>'pathId'=p->>'id'
  )
  select coalesce(jsonb_agg(jsonb_build_object('time',s->'time','groups',(
    select jsonb_agg((select coalesce(jsonb_agg(h.id order by h.id),'[]') from hosted h
      where h.sort=split.sort and exists(select from jsonb_array_elements_text(p->'travelerIds') person
        where (h.host=p->>'id' and not coalesce((h.attendance->'exclude') ? person,false))
          or (h.attendance->'include') ? person)) order by place)
      from path where path.sort=split.sort)) order by sort),'[]') from split
$$;

create or replace function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'schemaVersion',3,'id',t.id,'title',t.document->'title','destination',t.document->'destination',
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
    'travelers',jsonb_build_array(),'splits',jsonb_build_array(),
    'journeys',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
    'plans',itinit_private.public_plans(t),
    'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

do $$
declare t itinit_private.trips;
begin
  for t in select * from itinit_private.trips loop
    perform itinit_private.check_trip(itinit_private.document(t));
  end loop;
end $$;

commit;
