begin;

-- Keep the existing locked membership, revision and itinerary checks. Only
-- timed legs are visits. Journey ordering, passengers and pending routes are
-- private trip metadata, outside the public itinerary's allowlist.
alter function public.itinit_save_trip(jsonb,integer) rename to save_trip_with_stays;
alter function public.save_trip_with_stays(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.save_trip_with_stays(jsonb,integer) from public,anon,authenticated;

create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  doc jsonb;
  journeys jsonb;
  j jsonb;
  leg jsonb;
  pending jsonb;
  visit jsonb;
  people text[];
  used text[] := '{}';
  records text[];
  arrival timestamptz;
  departure timestamptz;
  mode text;
begin
  if p_revision is not null and not p_trip ? 'journeys' then
    select document->'journeys' into journeys from itinit_private.trips where id=p_trip->>'id' for update;
  end if;
  p_trip := p_trip || jsonb_build_object('journeys',coalesce(p_trip->'journeys',journeys,'[]'::jsonb));
  result := itinit_private.save_trip_with_stays(p_trip,p_revision);
  doc := result->'trip';
  select array(select r->>'id' from unnest(array['activities','visits','stays','blocks','dayIdeas',
      'travelers','regions','categories','splits','nightOverrides']) k, jsonb_array_elements(doc->k) r)
    into records;
  for j in select value from jsonb_array_elements(doc->'journeys') loop
    if j->>'tripId' is distinct from doc->>'id' or coalesce(j->>'id','')=''
      or j->>'id'=any(records) or coalesce((j->>'revision')::integer,0)<1
      or jsonb_typeof(j->'legs') is distinct from 'array' or jsonb_array_length(j->'legs')=0 then
      raise exception 'Invalid journey' using errcode='22023';
    end if;
    records := array_append(records,j->>'id');
    arrival := null;
    for leg in select value from jsonb_array_elements(j->'legs') loop
      if coalesce(leg->>'id','')='' or leg->>'id'=any(used) then
        raise exception 'Duplicate or missing leg' using errcode='22023';
      end if;
      used := array_append(used,leg->>'id');
      if leg ? 'travelerIds' then
        select array_agg(id) into people from jsonb_array_elements_text(leg->'travelerIds') id;
        if people is null or cardinality(people) <> (select count(distinct id) from unnest(people) id)
          or exists(select 1 from unnest(people) id where not exists(
            select 1 from jsonb_array_elements(doc->'travelers') t where t->>'id'=id)) then
          raise exception 'Invalid leg passengers' using errcode='22023';
        end if;
      end if;
      if leg ? 'pending' then
        pending := leg->'pending';
        mode := pending->>'activityId';
        if leg->>'id'=any(records) or pending->>'date' is null or pending->>'arrivalDate' is null
          or (pending->>'date')::date not between (doc->>'startDate')::date and (doc->>'endDate')::date
          or (pending->>'arrivalDate')::date not between (doc->>'startDate')::date and (doc->>'endDate')::date+1
          or coalesce(trim(pending#>>'{route,from}'),'')='' or coalesce(trim(pending#>>'{route,to}'),'')=''
          or coalesce(pending->>'departureZone','')='' or coalesce(pending->>'arrivalZone','')=''
          or (pending ? 'booking' and pending#>>'{booking,activityId}' is distinct from mode) then
          raise exception 'Invalid untimed leg' using errcode='22023';
        end if;
        -- Use each endpoint's local day as a window, including 23/25-hour days.
        departure := greatest(arrival,(pending->>'date')::date::timestamp at time zone (pending->>'departureZone'));
        arrival := greatest(departure+interval '1 minute',
          (pending->>'arrivalDate')::date::timestamp at time zone (pending->>'arrivalZone'));
        if departure >= (((pending->>'date')::date+1)::timestamp at time zone (pending->>'departureZone'))
          or arrival >= (((pending->>'arrivalDate')::date+1)::timestamp at time zone (pending->>'arrivalZone')) then
          raise exception 'Impossible journey dates' using errcode='22023';
        end if;
        records := array_append(records,leg->>'id');
      else
        select v into visit from jsonb_array_elements(doc->'visits') v where v->>'id'=leg->>'id';
        mode := visit#>>'{plan,activityId}';
        if visit#>>'{plan,kind}' is distinct from 'activity' or visit->>'regionBlockId' is not null
          or coalesce(trim(visit#>>'{route,from}'),'')='' or coalesce(trim(visit#>>'{route,to}'),'')=''
          or exists(select 1 from jsonb_array_elements(doc->'splits') s,
              jsonb_array_elements(s->'paths') p where (p->'visitIds') ? (leg->>'id')) then
          raise exception 'Invalid transport visit' using errcode='22023';
        end if;
        if (visit#>>'{time,start,instant}')::timestamptz < arrival then
          raise exception 'Connection leaves before arrival' using errcode='22023';
        end if;
        arrival := (visit#>>'{time,end,instant}')::timestamptz;
      end if;
      if not exists(select 1 from jsonb_array_elements(doc->'activities') a
          where a->>'id'=mode and a->>'kind'='transport'
            and (a->>'subcategory' is distinct from 'Flight' or not leg ? 'pending'
              or (pending->>'arrivalDate')::date <= (doc->>'endDate')::date)) then
        raise exception 'Unknown transport mode' using errcode='22023';
      end if;
    end loop;
  end loop;
  return result;
end $$;
revoke all on function public.itinit_save_trip(jsonb,integer) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer) to authenticated;
commit;
