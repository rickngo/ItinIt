begin;

-- A trip with one of these mistakes could be saved by a direct call, and would then not open.

create function itinit_private.local_day(endpoint jsonb,zone text default null) returns date
language sql immutable set search_path='' as $$
  select ((endpoint->>'instant')::timestamptz at time zone coalesce(zone,endpoint->>'zone'))::date
$$;

-- An unknown name raises an error by itself. Postgres also takes an abbreviation with an offset,
-- such as ABC3, which browsers don't know.
create function itinit_private.check_zone(zone text) returns void
language plpgsql immutable set search_path='' as $$
begin
  if (zone<>'' and zone !~ '^[^/]*[<>,:]' and zone !~ '^[A-Za-z]+[+-]?[0-9]+$') is not true then
    raise exception 'Unknown time zone' using errcode='22023'; end if;
  perform timestamptz '2000-01-01 00:00Z' at time zone zone;
end $$;

create function itinit_private.check_zones(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_zone(zone) from (
    select e->>k zone from itinit_private.list(doc->'visits') v
      cross join lateral (
        select v->'time' r union all select v->'flightTime'
        union all select b->'ticketTime' from itinit_private.list(v->'bookings') b) ranges
      cross join lateral (values (r->'start'),(r->'end')) ends(e)
      cross join (values ('zone'),('localZone')) keys(k)
      where jsonb_typeof(r)='object' and (k='zone' or e ? k)
    union select s#>>array['time',k,'zone'] from itinit_private.list(doc->'splits') s,
      (values ('start'),('end')) ends(k)
    union select l#>>array['pending',k] from itinit_private.list(doc->'journeys') j,
      itinit_private.list(j->'legs') l,(values ('departureZone'),('arrivalZone')) keys(k)
      where l ? 'pending') zones;
end $$;

create function itinit_private.check_activities(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  if exists(select from itinit_private.list(doc->'activities') a
      where (trim(a->>'name')<>'' and a->>'kind' in ('activity','food','transport','hotel')
        and (not a ? 'suggestedDuration' or (a->>'suggestedDuration')::integer between 1 and 1439)) is not true)
    or exists(select from itinit_private.list(doc->'regions') r where (trim(r->>'name')<>'') is not true) then
    raise exception 'Invalid activity' using errcode='22023'; end if;
  if exists(select from itinit_private.list(doc->'dayIdeas') i where (case i#>>'{placement,kind}'
      when 'day' then (i#>>'{placement,date}')::date between (doc->>'startDate')::date and (doc->>'endDate')::date
      when 'parent' then true end) is not true) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
end $$;

create function itinit_private.check_visit_days(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  first_day date:=(doc->>'startDate')::date;
  last_day date:=(doc->>'endDate')::date;
  modes text[]:=array(select a->>'id' from itinit_private.list(doc->'activities') a where a->>'kind'='transport');
  v jsonb;
  ends_on date;
begin
  for v in select itinit_private.list(doc->'visits') loop
    if (v ? 'route') is distinct from
        (v#>>'{plan,kind}'='activity' and v#>>'{plan,activityId}'=any(modes))
      or (v ? 'flightTime' and not v ? 'route') then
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
      or (v ? 'flightTime' and not ends_on between first_day and last_day)
      or (ends_on>last_day+1 and exists(select from itinit_private.list(v->'bookings') b
        where b ? 'ticketTime')) then
      raise exception 'Visit outside the trip' using errcode='22023'; end if;
  end loop;
  if exists(select from itinit_private.list(doc->'stays') s,itinit_private.list(s->'bookings') b
    group by s->>'id',b->>'activityId' having count(*)>1) then
    raise exception 'Two bookings for one hotel' using errcode='22023'; end if;
end $$;

create or replace function itinit_private.check_trip(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_records(doc);
  perform itinit_private.check_activities(doc);
  perform itinit_private.check_visits(doc);
  perform itinit_private.check_zones(doc);
  perform itinit_private.check_visit_days(doc);
  perform itinit_private.check_splits(doc);
  perform itinit_private.check_parents(doc);
  perform itinit_private.check_stays(doc);
  perform itinit_private.check_journeys(doc);
  perform itinit_private.check_transport(doc);
end $$;

revoke all on function itinit_private.local_day(jsonb,text),itinit_private.check_zone(text),
  itinit_private.check_zones(jsonb),itinit_private.check_activities(jsonb),
  itinit_private.check_visit_days(jsonb) from public,anon,authenticated;

do $$
declare t itinit_private.trips;
begin
  for t in select * from itinit_private.trips loop
    perform itinit_private.check_trip(itinit_private.document(t));
  end loop;
end $$;

commit;
