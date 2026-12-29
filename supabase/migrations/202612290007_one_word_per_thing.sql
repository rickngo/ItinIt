begin;

-- One word for each thing, as in GLOSSARY.md: stay instead of hotel, transport instead of journey, and
-- separate plans instead of split. This is trip format 4.

alter table itinit_private.splits rename to separate_plans;
alter table itinit_private.split_paths rename to paths;
alter table itinit_private.paths rename column split_id to separate_plans_id;
alter table itinit_private.path_travelers rename column split_id to separate_plans_id;
alter table itinit_private.journeys rename to transport;
alter table itinit_private.journey_legs rename to transport_legs;
alter table itinit_private.transport_legs rename column journey_id to transport_id;

do $$
declare c record;
begin
  for c in select conrelid::regclass as owner,conname as old,
      replace(replace(replace(replace(replace(conname,'split_paths','paths'),'splits','separate_plans'),
        'split_id','separate_plans_id'),'journeys','transport'),'journey','transport') as new
    from pg_catalog.pg_constraint
    where connamespace='itinit_private'::regnamespace and conname ~ 'split|journey' loop
    execute format('alter table %s rename constraint %I to %I',c.owner,c.old,c.new);
  end loop;
end $$;

alter table itinit_private.activities drop constraint activities_kind_check;
update itinit_private.activities set kind='stay' where kind='hotel';
alter table itinit_private.activities add constraint activities_kind_check
  check (kind in ('activity','food','stay'));

alter table itinit_private.night_overrides drop constraint night_overrides_status_check;
update itinit_private.night_overrides set status=case status
  when 'Needs accommodation' then 'No stay yet' when 'No accommodation needed' then 'No stay needed' else status end;
alter table itinit_private.night_overrides add constraint night_overrides_status_check
  check (status in ('No stay needed','No stay yet','In transit'));

update itinit_private.changes set collection=case collection
  when 'journeys' then 'transport' else 'separatePlans' end where collection in ('journeys','splits');

alter function itinit_private.check_splits(itinit_private.trips) rename to check_separate_plans;
alter function itinit_private.read_splits(text,text[]) rename to read_separate_plans;
alter function itinit_private.check_journeys(itinit_private.trips) rename to check_transport;
alter function itinit_private.read_journeys(text,text[]) rename to read_transport;
alter function itinit_private.public_journeys(text) rename to public_transport;

-- The same functions as before, in the new words.

create or replace function public.itinit_join_trip(p_token text) returns text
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
  if exists(select from itinit_private.travelers r where trip_id=t.id and not exists(
    select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=r.id)) then
    insert into itinit_private.editors(trip_id,account_id) values(t.id,who);
  else
    insert into itinit_private.editors(trip_id,account_id,decided) values(t.id,who,true);
    perform itinit_private.add_traveler(t.id,who,added);
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,automatic)
      values(t.id,added,who,true);
    perform itinit_private.raise_revision(t.id,jsonb_build_object('travelers',jsonb_build_array(added))
      || (select coalesce(jsonb_object_agg('separatePlans',ids),'{}') from (
        select jsonb_agg(id) ids from itinit_private.separate_plans where trip_id=t.id having count(*)>0) k));
  end if;
  return t.id;
end $$;

create or replace function itinit_private.public_activities(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  with shown as (
    select chosen_id id from itinit_private.visits where trip_id=trip_key
    union select activity_id from itinit_private.day_ideas where trip_id=trip_key and day is not null
    union select chosen_id from itinit_private.stays where trip_id=trip_key
  ), listed as (
    select id,name,kind,address,subcategory,nullif(itinerary_only,false) itinerary_only
      from itinit_private.activities where trip_id=trip_key and id in (select id from shown)
    union all select 'public-choice-' || id,label,'activity',null,null,null
      from itinit_private.visits where trip_id=trip_key and chosen_id is null
    union all select 'public-stay-' || id,'Comparing · ' || (select count(*) from itinit_private.stay_options o
        where o.trip_id=trip_key and o.stay_id=s.id) || ' options','stay',null,null,null
      from itinit_private.stays s where trip_id=trip_key and chosen_id is null
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
    'name',name,'kind',kind,'address',address,'subcategory',subcategory,'itineraryOnly',itinerary_only))
    order by id),'[]') from listed
$$;

-- What anyone with a view link can read. Every field is named, so that a new private one stays private.
create or replace function itinit_private.public_plans(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
    'groups',(select jsonb_agg((select coalesce(jsonb_agg(v.id order by v.id),'[]') from itinit_private.visits v
        join itinit_private.paths host on host.trip_id=v.trip_id and host.id=v.path_id
        where v.trip_id=t.id and host.separate_plans_id=s.id and exists(select from itinit_private.path_travelers m
          left join itinit_private.visit_exceptions e
            on e.trip_id=t.id and e.visit_id=v.id and e.traveler_id=m.traveler_id
          where m.trip_id=t.id and m.separate_plans_id=s.id and m.path_id=p.id and coalesce(e.attends,host.id=p.id)))
        order by p.position)
      from itinit_private.paths p where p.trip_id=t.id and p.separate_plans_id=s.id)) order by position),'[]')
  from itinit_private.separate_plans s where trip_id=t.id
$$;

create or replace function itinit_private.public_legs(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.id,
      'counts',for_everyone or exists(select from itinit_private.leg_passengers p where p.trip_id=t.id
        and p.leg_id=l.id and p.traveler_id=itinit_private.clock_traveler(t)),
      'assumed',zone_assumed,
      'pending',case when departure_day is not null then jsonb_build_object('date',departure_day,
        'arrivalDate',arrival_day,'from',departure_zone,'zone',arrival_zone,
        'flight',coalesce(itinit_private.is_flight(l),false)) end)) order by l.position)
    from itinit_private.transport_legs l where l.trip_id=t.id and l.transport_id=j.id) order by j.position),'[]')
  from itinit_private.transport j where trip_id=t.id
$$;

create or replace function itinit_private.check_document(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','separatePlans','visits','dayIdeas','stays',
    'transport','nightOverrides'];
begin
  if doc->>'schemaVersion' is distinct from '4' then
    raise exception 'ItinIt was updated. Reload the page, then make this change again.'
      using errcode='22023'; end if;
  if length(doc::text)>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;
  if exists(select from unnest(lists) k where jsonb_typeof(doc->k) is distinct from 'array') then
    raise exception 'Expected record array' using errcode='22023'; end if;
  if exists(select from unnest(lists) k,itinit_private.list(doc->k) r
    where r->>'tripId' is distinct from doc->>'id') then
    raise exception 'Invalid record identity' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_ids(key text) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from (
      select id from itinit_private.travelers where trip_id=key
      union all select id from itinit_private.activities where trip_id=key
      union all select id from itinit_private.transport_modes where trip_id=key
      union all select id from itinit_private.separate_plans where trip_id=key
      union all select id from itinit_private.paths where trip_id=key
      union all select id from itinit_private.visits where trip_id=key
      union all select id from itinit_private.day_ideas where trip_id=key
      union all select id from itinit_private.stays where trip_id=key
      union all select id from itinit_private.transport where trip_id=key
      union all select id from itinit_private.transport_legs where trip_id=key
      union all select id from itinit_private.night_overrides where trip_id=key) every
    group by id having count(*)>1) then
    raise exception 'Duplicate record identity' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_separate_plans(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.separate_plans s where trip_id=t.id
    and (coalesce(display_day,itinit_private.local_day(starts_at,start_zone)) not between t.start_date and t.end_date
      or itinit_private.local_day(ends_at,end_zone)>t.end_date+1
      or (select count(*) from itinit_private.paths p where p.trip_id=t.id and p.separate_plans_id=s.id)<2)) then
    raise exception 'Invalid separate plans' using errcode='22023'; end if;
  if exists(select from itinit_private.separate_plans a join itinit_private.separate_plans b on b.trip_id=a.trip_id and a.id<b.id
    where a.trip_id=t.id and a.starts_at<b.ends_at and b.starts_at<a.ends_at) then
    raise exception 'Separate plans overlap' using errcode='22023'; end if;
  if exists(select from itinit_private.paths where trip_id=t.id group by separate_plans_id,lower(name) having count(*)>1)
    or exists(select from itinit_private.paths p where trip_id=t.id and not exists(
      select from itinit_private.path_travelers m where m.trip_id=t.id and m.separate_plans_id=p.separate_plans_id and m.path_id=p.id)) then
    raise exception 'Invalid path' using errcode='22023'; end if;
  if exists(select from itinit_private.separate_plans s join itinit_private.travelers r on r.trip_id=s.trip_id
    where s.trip_id=t.id and not exists(select from itinit_private.path_travelers m
      where m.trip_id=t.id and m.separate_plans_id=s.id and m.traveler_id=r.id)) then
    raise exception 'Invalid traveler assignment' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_visits(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.visits v where trip_id=t.id
    and (coalesce(display_day,itinit_private.local_day(starts_at,start_zone)) not between t.start_date and t.end_date
      or (itinit_private.local_day(ends_at,end_zone)>t.end_date+1 and exists(
        select from itinit_private.visit_bookings b where b.trip_id=t.id and b.visit_id=v.id
          and b.ticket_starts_at is not null)))) then
    raise exception 'Visit outside the trip' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      left join itinit_private.visit_options o on o.trip_id=v.trip_id and o.visit_id=v.id
    where v.trip_id=t.id group by v.id,v.label
      having count(o.activity_id)=0 or (v.label is null and count(*)>1)) then
    raise exception 'Invalid visit plan' using errcode='22023'; end if;
  if exists(select from (select parent_id from itinit_private.visits where trip_id=t.id
      union select parent_id from itinit_private.day_ideas where trip_id=t.id) inside
    join itinit_private.visits v on v.trip_id=t.id and v.id=inside.parent_id where not v.holds) then
    raise exception 'Invalid parent activity' using errcode='22023'; end if;
  if exists(select from itinit_private.day_ideas where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.paths p on p.trip_id=v.trip_id and p.id=v.path_id
      join itinit_private.separate_plans s on s.trip_id=v.trip_id and s.id=p.separate_plans_id
    where v.trip_id=t.id and not (v.starts_at<s.ends_at and s.starts_at<v.ends_at
      and (v.crossing or (s.starts_at<=v.starts_at and v.ends_at<=s.ends_at)))) then
    raise exception 'Invalid path visit or time' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.visit_exceptions e on e.trip_id=v.trip_id and e.visit_id=v.id
    where v.trip_id=t.id and v.path_id is null) then
    raise exception 'Visit attendance outside separate plans' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.visit_exceptions e on e.trip_id=v.trip_id and e.visit_id=v.id
    where v.trip_id=t.id group by v.id,v.path_id having not bool_or(e.attends) and not exists(
      select from itinit_private.path_travelers m where m.trip_id=t.id and m.path_id=v.path_id
        and m.traveler_id<>all(array_agg(e.traveler_id)))) then
    raise exception 'Empty attendance' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_stays(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.stays s
      left join itinit_private.stay_options o on o.trip_id=s.trip_id and o.stay_id=s.id
      left join itinit_private.activities a on a.trip_id=o.trip_id and a.id=o.activity_id
    where s.trip_id=t.id group by s.trip_id,s.id having not coalesce(bool_and(a.kind='stay'),false)
      or (s.chosen_id is null and count(*)<2)
      or s.check_in<t.start_date or s.check_out>t.end_date+1) then
    raise exception 'Invalid stay or place to stay' using errcode='22023'; end if;
  if exists(select from itinit_private.stays s where trip_id=t.id and for_everyone=exists(
    select from itinit_private.stay_guests g where g.trip_id=t.id and g.stay_id=s.id)) then
    raise exception 'Invalid stay guests' using errcode='22023'; end if;
  if exists(select from itinit_private.night_overrides where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid overnight override' using errcode='22023'; end if;
end $$;

-- A leg without times has a window: the local days it leaves and arrives, which can last 23 or 25
-- hours. This returns the earliest it can arrive.
create or replace function itinit_private.earliest_arrival(l itinit_private.transport_legs, previous timestamp with time zone) returns timestamp with time zone
language plpgsql immutable set search_path='' as $$
declare
  leaves timestamp:=l.departure_day;
  arrives timestamp:=l.arrival_day;
  departure timestamptz:=greatest(previous,leaves at time zone l.departure_zone);
  arrival timestamptz:=greatest(departure+interval '1 minute',arrives at time zone l.arrival_zone);
begin
  if departure>=(leaves+interval '1 day') at time zone l.departure_zone
    or arrival>=(arrives+interval '1 day') at time zone l.arrival_zone then
    raise exception 'Impossible transport dates' using errcode='22023'; end if;
  return arrival;
end $$;

create or replace function itinit_private.is_flight(l itinit_private.transport_legs) returns boolean
language sql stable set search_path='' as $$
  select 'Flight'=coalesce(l.type,(select type from itinit_private.transport_modes
    where trip_id=l.trip_id and id=l.mode_id))
$$;

create or replace function itinit_private.check_transport(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
declare
  leg itinit_private.transport_legs;
  current_id text;
  arrival timestamptz;
begin
  if exists(select from itinit_private.transport j where trip_id=t.id and not exists(
    select from itinit_private.transport_legs l where l.trip_id=t.id and l.transport_id=j.id)) then
    raise exception 'Invalid transport' using errcode='22023'; end if;
  if exists(select from itinit_private.transport_legs l where trip_id=t.id and for_everyone=exists(
    select from itinit_private.leg_passengers p where p.trip_id=t.id and p.leg_id=l.id)) then
    raise exception 'Invalid leg passengers' using errcode='22023'; end if;
  if exists(select from itinit_private.transport_legs l,lateral (select
      coalesce(departure_day,itinit_private.local_day(starts_at,start_zone)) leaves,
      coalesce(arrival_day,itinit_private.local_day(ends_at,end_zone)) arrives) days
    where trip_id=t.id and (leaves not between t.start_date and t.end_date or arrives not between t.start_date
      and t.end_date+case when itinit_private.is_flight(l) then 0 else 1 end)) then
    raise exception 'Transport outside the trip' using errcode='22023'; end if;
  for leg in select * from itinit_private.transport_legs where trip_id=t.id order by transport_id,position loop
    if leg.transport_id is distinct from current_id then arrival:=null; end if;
    current_id:=leg.transport_id;
    if leg.starts_at is null then arrival:=itinit_private.earliest_arrival(leg,arrival);
    elsif leg.starts_at<arrival then
      raise exception 'Connection leaves before arrival' using errcode='22023';
    else arrival:=leg.ends_at;
    end if;
  end loop;
end $$;

create or replace function itinit_private.check_trip(key text) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips;
begin
  set constraints all immediate;
  select * into strict t from itinit_private.trips where id=key;
  perform itinit_private.check_ids(key);
  perform itinit_private.check_separate_plans(t);
  perform itinit_private.check_visits(t);
  perform itinit_private.check_stays(t);
  perform itinit_private.check_transport(t);
  return t;
end $$;

create or replace function itinit_private.has_booking(key text, person text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from itinit_private.stays s
      where trip_id=key and exists(select from itinit_private.stay_bookings b where b.trip_id=key and b.stay_id=s.id)
        and (for_everyone or exists(select from itinit_private.stay_guests g
          where g.trip_id=key and g.stay_id=s.id and g.traveler_id=person)))
    or exists(select from itinit_private.transport_legs l where trip_id=key and booked
      and (for_everyone or exists(select from itinit_private.leg_passengers p
        where p.trip_id=key and p.leg_id=l.id and p.traveler_id=person)))
    or exists(select from itinit_private.visits v
      where trip_id=key and exists(select from itinit_private.visit_bookings b where b.trip_id=key and b.visit_id=v.id)
        and (path_id is null or coalesce(
          (select attends from itinit_private.visit_exceptions e
            where e.trip_id=key and e.visit_id=v.id and e.traveler_id=person),
          exists(select from itinit_private.path_travelers m
            where m.trip_id=key and m.path_id=v.path_id and m.traveler_id=person))))
$$;

-- Joining the roster changes only the first path of separate plans. Bookings and legs that name people
-- stay as they are.
create or replace function itinit_private.add_traveler(key text, who uuid, traveler text) returns void
language plpgsql set search_path='' as $$
declare
  person jsonb:=itinit_private.person(who);
  taken text[]:=array(select lower(name) from itinit_private.travelers where trip_id=key);
  base text:=itinit_private.trimmed(person->>'name');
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
  insert into itinit_private.travelers(trip_id,id,revision,name,position)
    select key,traveler,1,label,coalesce(max(position),0)+1 from itinit_private.travelers where trip_id=key;
  insert into itinit_private.path_travelers(trip_id,separate_plans_id,path_id,traveler_id,position)
    select key,p.separate_plans_id,p.id,traveler,1+(select count(*) from itinit_private.path_travelers m
        where m.trip_id=key and m.separate_plans_id=p.separate_plans_id and m.path_id=p.id)
      from itinit_private.paths p where trip_id=key and position=1;
  update itinit_private.separate_plans set revision=revision+1 where trip_id=key;
end $$;

create or replace function itinit_private.public_stays(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'options',jsonb_build_array(jsonb_build_object('activityId',shown)),'primaryActivityId',shown,
      'checkIn',check_in,'checkOut',check_out,'bookings',jsonb_build_array()) order by id),'[]')
  from itinit_private.stays,lateral (select coalesce(chosen_id,'public-stay-' || id) shown) place
  where trip_id=trip_key
$$;

-- Only transport with times, which is what the calendar shows.
create or replace function itinit_private.public_transport(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(transport order by place),'[]') from (
    select j.position place,jsonb_build_object('id',j.id,'tripId',trip_key,'revision',1,'legs',jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object('id',l.id,'type',l.type,'modeId',l.mode_id,
          'route',jsonb_build_object('from',l.route_from,'to',l.route_to),
          'time',itinit_private.time_range(l.starts_at,l.start_zone,l.ends_at,l.end_zone,l.display_day)))
        order by l.position)) transport
    from itinit_private.transport j join itinit_private.transport_legs l on l.trip_id=j.trip_id and l.transport_id=j.id
    where j.trip_id=trip_key and l.starts_at is not null group by j.trip_id,j.id) timed
$$;

create or replace function itinit_private.read_transport(key text, only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'tripId',key,'revision',j.revision,'legs',(
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.id,'type',l.type,'modeId',l.mode_id,
          'route',jsonb_build_object('from',l.route_from,'to',l.route_to),
          'time',itinit_private.time_range(l.starts_at,l.start_zone,l.ends_at,l.end_zone,l.display_day),
          'pending',case when l.departure_day is not null then jsonb_build_object('date',l.departure_day,
            'arrivalDate',l.arrival_day,'departureZone',l.departure_zone,'arrivalZone',l.arrival_zone) end,
          'travelerIds',(select jsonb_agg(p.traveler_id order by p.position)
            from itinit_private.leg_passengers p where p.trip_id=key and p.leg_id=l.id),
          'zoneAssumed',nullif(l.zone_assumed,false),'service',l.service,'seat',l.seat,
          'duration',l.duration,'notes',l.notes,
          'booking',case when l.booked then jsonb_build_object('reference',l.reference,'ticketTime',
            itinit_private.time_range(l.ticket_starts_at,l.ticket_start_zone,l.ticket_ends_at,l.ticket_end_zone,
              l.ticket_display_day)) end,
          'reservedRoute',case when l.reserved_from is not null
            then jsonb_build_object('from',l.reserved_from,'to',l.reserved_to) end)) order by l.position)
        from itinit_private.transport_legs l where l.trip_id=key and l.transport_id=j.id)) order by j.position),'[]')
  from itinit_private.transport j where j.trip_id=key and (only_ids is null or j.id=any(only_ids))
$$;

create or replace function itinit_private.read_separate_plans(key text, only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'tripId',key,'revision',s.revision,'title',s.title,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'paths',(select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'travelerIds',(
          select jsonb_agg(m.traveler_id order by m.position) from itinit_private.path_travelers m
            where m.trip_id=key and m.separate_plans_id=s.id and m.path_id=p.id)) order by p.position)
        from itinit_private.paths p where p.trip_id=key and p.separate_plans_id=s.id)) order by s.position),'[]')
  from itinit_private.separate_plans s where s.trip_id=key and (only_ids is null or s.id=any(only_ids))
$$;

create or replace function itinit_private.document(t itinit_private.trips, only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('schemaVersion',4,'id',t.id,'title',t.title,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone,
    'travelers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',revision,
        'name',name) order by position),'[]') from itinit_private.travelers
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'activities',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'name',name,'kind',kind,'subcategory',subcategory,'region',region,
        'subRegion',sub_region,'address',address,'website',website,'notes',notes,
        'suggestedDuration',suggested_duration,'policyIn',to_char(policy_in,'HH24:MI'),
        'policyOut',to_char(policy_out,'HH24:MI'),'itineraryOnly',nullif(itinerary_only,false))) order by id),'[]')
      from itinit_private.activities
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'modes',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'name',name,'type',type,'notes',notes,'website',website)) order by id),'[]')
      from itinit_private.transport_modes
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'activityId',activity_id,'order',sort,'notes',notes,
        'placement',case when day is not null then jsonb_build_object('kind','day','date',day)
          else jsonb_build_object('kind','parent','parentId',parent_id) end)) order by id),'[]')
      from itinit_private.day_ideas
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'nightOverrides',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'day',day,'travelerId',traveler_id,'status',status,'reason',reason)) order by id),'[]')
      from itinit_private.night_overrides
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'visits',itinit_private.read_visits(t.id,only_ids),
    'stays',itinit_private.read_stays(t.id,only_ids),
    'transport',itinit_private.read_transport(t.id,only_ids),
    'separatePlans',itinit_private.read_separate_plans(t.id,only_ids))
$$;

-- Writes all of a trip, or only the records that a change names.
create or replace function itinit_private.write_trip(doc jsonb, only_ids jsonb) returns void
language plpgsql set search_path='' as $$
declare
  key text:=doc->>'id';
  owners text[];
begin
  set constraints all deferred;
  update itinit_private.trips set title=doc->>'title',destination=doc->>'destination',
    start_date=(doc->>'startDate')::date,end_date=(doc->>'endDate')::date,time_zone=doc->>'timeZone' where id=key;

  if only_ids is null or only_ids ? 'travelers' then
    owners:=itinit_private.names(only_ids->'travelers');
    perform itinit_private.write_rows('travelers',key,(
      select jsonb_agg(r || jsonb_build_object('position',itinit_private.place(old.position,n,last)))
        from itinit_private.list(doc->'travelers') with ordinality x(r,n)
          left join itinit_private.travelers old on only_ids is not null and old.trip_id=key and old.id=r->>'id',
          (select max(position) last from itinit_private.travelers where only_ids is not null and trip_id=key) others),'id',owners);
  end if;

  if only_ids is null or only_ids ? 'activities' then
    owners:=itinit_private.names(only_ids->'activities');
    perform itinit_private.write_rows('activities',key,(
      select jsonb_agg(r || jsonb_build_object('sub_region',r->'subRegion','suggested_duration',r->'suggestedDuration',
          'policy_in',r->'policyIn','policy_out',r->'policyOut','itinerary_only',coalesce(r->'itineraryOnly','false')))
        from itinit_private.list(doc->'activities') r),'id',owners);
  end if;

  if only_ids is null or only_ids ? 'modes' then
    owners:=itinit_private.names(only_ids->'modes');
    perform itinit_private.write_rows('transport_modes',key,doc->'modes','id',owners);
  end if;

  if only_ids is null or only_ids ? 'separatePlans' then
    owners:=itinit_private.names(only_ids->'separatePlans');
    perform itinit_private.write_rows('separate_plans',key,(
      select jsonb_agg(r || itinit_private.time_columns(r->'time') || jsonb_build_object('position',itinit_private.place(old.position,n,last)))
        from itinit_private.list(doc->'separatePlans') with ordinality x(r,n)
          left join itinit_private.separate_plans old on only_ids is not null and old.trip_id=key and old.id=r->>'id',
          (select max(position) last from itinit_private.separate_plans where only_ids is not null and trip_id=key) others),'id',owners);
    perform itinit_private.write_rows('paths',key,(
      select jsonb_agg(p || jsonb_build_object('separate_plans_id',s->'id','position',n))
        from itinit_private.list(doc->'separatePlans') s,itinit_private.list(s->'paths') with ordinality x(p,n)),'separate_plans_id',owners);
    perform itinit_private.write_rows('path_travelers',key,(
      select jsonb_agg(jsonb_build_object('separate_plans_id',s->'id','path_id',p->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'separatePlans') s,itinit_private.list(s->'paths') p,
          itinit_private.list(p->'travelerIds') with ordinality x(person,n)),'separate_plans_id',owners);
  end if;

  if only_ids is null or only_ids ? 'visits' then
    owners:=itinit_private.names(only_ids->'visits');
    perform itinit_private.write_rows('visits',key,(
      select jsonb_agg(r || itinit_private.time_columns(r->'time') || jsonb_build_object(
          'label',case r#>>'{plan,kind}' when 'choice' then coalesce(r#>'{plan,label}','""') end,
          'chosen_id',r#>case r#>>'{plan,kind}' when 'choice' then '{plan,primaryActivityId}'
            else '{plan,activityId}' end::text[],
          'holds',coalesce(r->'holds','false'),'parent_id',r->'parentId','path_id',r->'pathId',
          'crossing',coalesce(r#>'{attendance,crossing}','false')))
        from itinit_private.list(doc->'visits') r),'id',owners);
    perform itinit_private.write_rows('visit_options',key,(
      select jsonb_agg(jsonb_build_object('visit_id',r->'id','activity_id',option,'position',n))
        from itinit_private.list(doc->'visits') r,itinit_private.list(case r#>>'{plan,kind}'
          when 'choice' then r#>'{plan,candidateActivityIds}'
          else jsonb_build_array(r#>'{plan,activityId}') end) with ordinality x(option,n)),'visit_id',owners);
    perform itinit_private.write_rows('visit_bookings',key,(
      select jsonb_agg(itinit_private.time_columns(b->'ticketTime','ticket_') || jsonb_build_object(
          'visit_id',r->'id','position',n,'activity_id',b->'activityId','reference',b->'reference',
          'zone_chosen',coalesce(b->'zoneChosen','false')))
        from itinit_private.list(doc->'visits') r,itinit_private.list(r->'bookings') with ordinality x(b,n)),'visit_id',owners);
    perform itinit_private.write_rows('visit_exceptions',key,(
      select jsonb_agg(jsonb_build_object('visit_id',r->'id','traveler_id',person,'attends',attends,'position',n))
        from itinit_private.list(doc->'visits') r,(values ('include',true),('exclude',false)) lists(name,attends),
          itinit_private.list(r->'attendance'->name) with ordinality x(person,n)),'visit_id',owners);
  end if;

  if only_ids is null or only_ids ? 'dayIdeas' then
    owners:=itinit_private.names(only_ids->'dayIdeas');
    perform itinit_private.write_rows('day_ideas',key,(
      select jsonb_agg(r || jsonb_build_object('activity_id',r->'activityId','sort',r->'order',
          'day',case r#>>'{placement,kind}' when 'day' then r#>'{placement,date}' end,
          'parent_id',case r#>>'{placement,kind}' when 'parent' then r#>'{placement,parentId}' end))
        from itinit_private.list(doc->'dayIdeas') r),'id',owners);
  end if;

  if only_ids is null or only_ids ? 'stays' then
    owners:=itinit_private.names(only_ids->'stays');
    perform itinit_private.write_rows('stays',key,(
      select jsonb_agg(r || jsonb_build_object('chosen_id',r->'primaryActivityId','check_in',r->'checkIn',
          'check_out',r->'checkOut','for_everyone',not r ? 'travelerIds'))
        from itinit_private.list(doc->'stays') r),'id',owners);
    perform itinit_private.write_rows('stay_options',key,(
      select jsonb_agg(o || jsonb_build_object('stay_id',r->'id','activity_id',o->'activityId','position',n,
          'quote_amount',o#>'{quote,amount}','quote_currency',o#>'{quote,currency}',
          'quote_basis',o#>'{quote,basis}','quote_fees',o#>'{quote,fees}',
          'quote_check_in',o#>'{quote,dates,checkIn}','quote_check_out',o#>'{quote,dates,checkOut}'))
        from itinit_private.list(doc->'stays') r,itinit_private.list(r->'options') with ordinality x(o,n)),'stay_id',owners);
    perform itinit_private.write_rows('stay_bookings',key,(
      select jsonb_agg(jsonb_build_object('stay_id',r->'id','activity_id',b->'activityId','position',n,
          'reference',b->'reference','reserved_check_in',b#>'{reserved,checkIn}',
          'reserved_check_out',b#>'{reserved,checkOut}'))
        from itinit_private.list(doc->'stays') r,itinit_private.list(r->'bookings') with ordinality x(b,n)),'stay_id',owners);
    perform itinit_private.write_rows('stay_guests',key,(
      select jsonb_agg(jsonb_build_object('stay_id',r->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'stays') r,itinit_private.list(r->'travelerIds') with ordinality x(person,n)),'stay_id',owners);
  end if;

  if only_ids is null or only_ids ? 'transport' then
    owners:=itinit_private.names(only_ids->'transport');
    perform itinit_private.write_rows('transport',key,(
      select jsonb_agg(r || jsonb_build_object('position',itinit_private.place(old.position,n,last)))
        from itinit_private.list(doc->'transport') with ordinality x(r,n)
          left join itinit_private.transport old on only_ids is not null and old.trip_id=key and old.id=r->>'id',
          (select max(position) last from itinit_private.transport where only_ids is not null and trip_id=key) others),'id',owners);
    perform itinit_private.write_rows('transport_legs',key,(
      select jsonb_agg(l || itinit_private.time_columns(l->'time')
          || itinit_private.time_columns(l#>'{booking,ticketTime}','ticket_') || jsonb_build_object(
          'transport_id',r->'id','position',n,'mode_id',l->'modeId',
          'route_from',l#>'{route,from}','route_to',l#>'{route,to}',
          'departure_day',l#>'{pending,date}','departure_zone',l#>'{pending,departureZone}',
          'arrival_day',l#>'{pending,arrivalDate}','arrival_zone',l#>'{pending,arrivalZone}',
          'zone_assumed',coalesce(l->'zoneAssumed','false'),'for_everyone',not l ? 'travelerIds',
          'booked',l ? 'booking','reference',l#>'{booking,reference}',
          'reserved_from',l#>'{reservedRoute,from}','reserved_to',l#>'{reservedRoute,to}'))
        from itinit_private.list(doc->'transport') r,itinit_private.list(r->'legs') with ordinality x(l,n)),'transport_id',owners);
    perform itinit_private.write_rows('leg_passengers',key,(
      select jsonb_agg(jsonb_build_object('leg_id',l->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'transport') r,itinit_private.list(r->'legs') l,
          itinit_private.list(l->'travelerIds') with ordinality x(person,n)),'leg_id',case when only_ids is not null then array(
        select l->>'id' from itinit_private.list(doc->'transport') r,itinit_private.list(r->'legs') l) end);
  end if;

  if only_ids is null or only_ids ? 'nightOverrides' then
    owners:=itinit_private.names(only_ids->'nightOverrides');
    perform itinit_private.write_rows('night_overrides',key,(
      select jsonb_agg(r || jsonb_build_object('traveler_id',r->'travelerId'))
        from itinit_private.list(doc->'nightOverrides') r),'id',owners);
  end if;
end $$;

-- Whether one change can depend on another, by what they touch. People, separate plans and the dates of
-- the trip decide who does what and when, and transport decides the clock.
create or replace function itinit_private.depends(a_collection text, a_id text, b_collection text, b_id text) returns boolean
language sql immutable set search_path='' as $$
  select a_id=b_id
    or (a_collection='modes' and b_collection='modes')
    or (a_collection='transport' and b_collection in ('transport','visits'))
    or ((a_collection in ('travelers','separatePlans') or a_id in ('startDate','endDate','timeZone'))
      and b_collection not in ('activities','modes') and b_id not in ('title','destination'))
$$;

create or replace function itinit_private.apply_change(t itinit_private.trips, change jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','separatePlans','visits','dayIdeas','stays',
    'transport','nightOverrides'];
  doc jsonb;
  touched jsonb;
begin
  if exists(select from itinit_private.changed_records(change) where id is null
    or collection<>all(lists || 'details'::text)
    or (collection='details' and id<>all(array['title','destination','startDate','endDate','timeZone']))) then
    raise exception 'Invalid change' using errcode='22023'; end if;
  if exists(select from itinit_private.changed_records(change) r
      left join itinit_private.travelers old on old.trip_id=t.id and old.id=r.id
    where collection='travelers' and (data is null or data->>'name'<>old.name or exists(
      select from itinit_private.removed_travelers d where d.trip_id=t.id and d.traveler_id=r.id))) then
    raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;

  doc:=jsonb_build_object('schemaVersion',4,'id',t.id,'title',t.title,'destination',t.destination,
      'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone)
    || coalesce(change->'details','{}')
    || (select jsonb_object_agg(k,coalesce(change#>array['records',k,'saved'],'[]')) from unnest(lists) k);
  select coalesce(jsonb_object_agg(collection,ids),'{}') into touched from (
    select collection,jsonb_agg(id) ids from itinit_private.changed_records(change)
      where collection<>'details' group by collection) k;
  perform itinit_private.check_document(doc);
  perform itinit_private.write_trip(doc,touched);

  t:=itinit_private.raise_revision(t.id,touched || case when change->'details'<>'{}' then jsonb_build_object(
    'details',(select jsonb_agg(k) from jsonb_object_keys(change->'details') k)) else '{}' end,length(change::text));
  if t.size_at_most>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;
  return itinit_private.check_trip(t.id);
end $$;

-- The records that differ between two versions of a trip, and the details of the trip itself.
create or replace function itinit_private.differences(old jsonb, new jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_object_agg(k,ids),'{}') from (
    select k,jsonb_agg(coalesce(a->>'id',b->>'id')) ids
      from unnest(array['travelers','activities','modes','separatePlans','visits','dayIdeas','stays','transport',
        'nightOverrides']) k,lateral (
          select a,b from itinit_private.list(old->k) a full join itinit_private.list(new->k) b
            on a->>'id'=b->>'id' where a is distinct from b) rows
      group by k
    union all select 'details',jsonb_agg(k) from unnest(array['title','destination','startDate','endDate',
      'timeZone']) k where old->k is distinct from new->k having count(*)>0) found
$$;

-- The app from before this release reads and saves trips in format 3, so these translate. A function that
-- answers with a trip takes the format that the app knows, and that app names none. The next release
-- removes the old words.

create function itinit_private.reworded(records jsonb,field text,words jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when jsonb_typeof(records)='array' then (
    select coalesce(jsonb_agg(case when words ? (r->>field) then r || jsonb_build_object(field,words->(r->>field))
      else r end order by n),'[]') from itinit_private.list(records) with ordinality x(r,n)) else records end
$$;

create function itinit_private.new_words(doc jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when doc->>'schemaVersion'='3' then doc-'journeys'-'splits' || jsonb_build_object(
    'schemaVersion',4,'transport',doc->'journeys','separatePlans',doc->'splits',
    'activities',itinit_private.reworded(doc->'activities','kind','{"hotel":"stay"}'),
    'nightOverrides',itinit_private.reworded(doc->'nightOverrides','status',
      '{"Needs accommodation":"No stay yet","No accommodation needed":"No stay needed"}')) else doc end
$$;

create function itinit_private.in_words(doc jsonb,p_format integer) returns jsonb
language sql immutable set search_path='' as $$
  select case when p_format=3 then doc-'transport'-'separatePlans' || jsonb_build_object(
    'schemaVersion',3,'journeys',doc->'transport','splits',doc->'separatePlans',
    'activities',itinit_private.reworded(doc->'activities','kind','{"stay":"hotel"}'),
    'nightOverrides',itinit_private.reworded(doc->'nightOverrides','status',
      '{"No stay yet":"Needs accommodation","No stay needed":"No accommodation needed"}')) else doc end
$$;

create function itinit_private.in_format(workspace jsonb,p_format integer) returns jsonb
language sql immutable set search_path='' as $$
  select workspace || jsonb_build_object('trip',itinit_private.in_words(workspace->'trip',p_format))
$$;

drop function public.itinit_load_trip(text),public.itinit_load_trips(jsonb,text[],text[]),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid),public.itinit_read_link(text);

create function public.itinit_load_trip(p_id text,p_format integer default 3) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select itinit_private.in_format(itinit_private.workspace(t),p_format) from itinit_private.trips t
    where t.id=p_id and auth.uid() in (select itinit_private.members(p_id)));
end $$;

create function public.itinit_load_trips(
  p_known jsonb default '{}',p_open text[] default null,p_only text[] default null,
  p_format integer default 3
) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(case
      when known=t.revision then itinit_private.membership(t) || jsonb_build_object('id',t.id)
      when known between itinit_private.noted_since(t) and t.revision then itinit_private.news(t,known)
      when known is null and t.id<>all(p_open) then itinit_private.membership(t) || jsonb_build_object(
        'unopened',true,'trip',jsonb_build_object('id',t.id,'title',t.title,'destination',t.destination,
          'startDate',t.start_date,'endDate',t.end_date))
      else itinit_private.in_format(itinit_private.workspace(t),p_format) end order by t.created_at,t.id),'[]')
    from itinit_private.trips t,lateral (select (p_known->>t.id)::integer known) k
    where t.id in (select itinit_private.trips_of(auth.uid())) and (p_only is null or t.id=any(p_only)));
end $$;

create or replace function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  t itinit_private.trips;
  doc jsonb:=itinit_private.new_words(p_trip);
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if (doc->>'id'<>'') is not true then raise exception 'Invalid trip' using errcode='22023'; end if;
  if p_revision is null then t:=itinit_private.create_trip(doc);
  else t:=itinit_private.update_trip(doc,p_revision);
  end if;
  -- In the same statement as the save, this would still read the trip from before it.
  return itinit_private.in_format(itinit_private.workspace(t),(p_trip->>'schemaVersion')::integer);
end $$;

create function public.itinit_change_traveler(
  p_id text,p_revision integer,p_action text,p_traveler text,
  p_from text default null,p_trip jsonb default null,p_confirm_bookings boolean default false,
  p_format integer default 3
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine text;
  linked uuid;
begin
  p_trip:=itinit_private.new_words(p_trip);
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.in_format(itinit_private.workspace(t),p_format);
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
  return itinit_private.in_format(itinit_private.workspace(t),p_format);
end $$;

create function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid,
  p_format integer default 3) returns jsonb language plpgsql security definer set search_path='' as $$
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
  return itinit_private.in_format(itinit_private.workspace(t),p_format);
end $$;

create function public.itinit_read_link(p_token text,p_format integer default 3) returns jsonb
language sql stable security definer set search_path='' as $$
  select itinit_private.in_words(jsonb_build_object(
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
    'legs',itinit_private.public_legs(t)),p_format)
  from itinit_private.trips t where t.view_token=p_token
$$;

do $$
declare f regprocedure;
begin
  for f in select oid from pg_catalog.pg_proc
    where pronamespace='itinit_private'::regnamespace or proname in ('itinit_load_trip','itinit_load_trips',
      'itinit_change_traveler','itinit_assign_traveler','itinit_read_link') loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
  end loop;
end $$;
grant execute on function public.itinit_load_trip(text,integer),
  public.itinit_load_trips(jsonb,text[],text[],integer),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean,integer),
  public.itinit_assign_traveler(text,integer,text,uuid,integer) to authenticated;
grant execute on function public.itinit_read_link(text,integer) to anon,authenticated;

commit;
