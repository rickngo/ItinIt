-- People can put an activity on the map themselves, as a pin or an area, and Google's areas are kept as areas. Both are the
-- corners of a rectangle, and a pin is one without a size.
begin;

create or replace function itinit_private.trip_format() returns integer
language sql immutable set search_path='' as $$ select 8 $$;

create function itinit_private.read_spot(south float8, west float8, north float8, east float8) returns jsonb
language sql stable set search_path='' as $$
  select case when south is not null then
    jsonb_build_object('south',south,'west',west,'north',north,'east',east) end
$$;

alter table itinit_private.activities
  add column south float8 check (south between -90 and 90),
  add column west float8 check (west between -180 and 180),
  add column north float8 check (north between -90 and 90),
  add column east float8 check (east between -180 and 180),
  add constraint activities_spot_check check (num_nulls(south,west,north,east) in (0,4)
    and ((south=north and west=east) or (south<north and west<>east)));

create or replace function itinit_private.read_activities(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'name',name,'kind',kind,'subcategory',subcategory,'region',region,'subRegion',sub_region,
      'address',address,'placeId',place_id,'spot',itinit_private.read_spot(south,west,north,east),
      'website',website,'notes',notes,'suggestedDuration',suggested_duration,
      'policyIn',to_char(policy_in,'HH24:MI'),'policyOut',to_char(policy_out,'HH24:MI'),
      'nightlyPrice',case when nightly_amount is not null then jsonb_build_object(
        'amount',nightly_amount,'currency',nightly_currency,'fees',nightly_fees) end,
      'cancellationPolicy',cancellation_policy,'itineraryOnly',nullif(itinerary_only,false))) order by id),'[]')
  from itinit_private.activities where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create or replace function itinit_private.write_activities(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.activities where trip_id=key and id=any(removed);
  insert into itinit_private.activities(trip_id,id,revision,name,kind,subcategory,region,sub_region,address,place_id,
      south,west,north,east,website,notes,suggested_duration,policy_in,policy_out,nightly_amount,nightly_currency,
      nightly_fees,cancellation_policy,itinerary_only)
    select key,id,revision,name,kind,subcategory,region,"subRegion",address,"placeId",
        (spot->>'south')::float8,(spot->>'west')::float8,(spot->>'north')::float8,(spot->>'east')::float8,website,notes,
        "suggestedDuration","policyIn","policyOut",("nightlyPrice"->>'amount')::numeric,"nightlyPrice"->>'currency',
        "nightlyPrice"->>'fees',"cancellationPolicy",coalesce("itineraryOnly",false)
      from jsonb_to_recordset(saved) r(id uuid,revision integer,name text,kind text,subcategory text,region text,
        "subRegion" text,address text,"placeId" text,spot jsonb,website text,notes text,"suggestedDuration" integer,
        "policyIn" itinit_private.clock,"policyOut" itinit_private.clock,"nightlyPrice" jsonb,
        "cancellationPolicy" text,"itineraryOnly" boolean)
    on conflict (trip_id,id) do update set revision=excluded.revision,name=excluded.name,kind=excluded.kind,
      subcategory=excluded.subcategory,region=excluded.region,sub_region=excluded.sub_region,
      address=excluded.address,place_id=excluded.place_id,
      south=excluded.south,west=excluded.west,north=excluded.north,east=excluded.east,
      website=excluded.website,notes=excluded.notes,suggested_duration=excluded.suggested_duration,policy_in=excluded.policy_in,policy_out=excluded.policy_out,
      nightly_amount=excluded.nightly_amount,nightly_currency=excluded.nightly_currency,
      nightly_fees=excluded.nightly_fees,cancellation_policy=excluded.cancellation_policy,
      itinerary_only=excluded.itinerary_only;
$$;

delete from itinit_private.map_positions;
alter table itinit_private.map_positions
  drop column latitude,
  drop column longitude,
  add column south float8 check (south between -90 and 90),
  add column west float8 check (west between -180 and 180),
  add column north float8 check (north between -90 and 90),
  add column east float8 check (east between -180 and 180),
  add constraint map_positions_spot_check check (num_nulls(south,west,north,east) in (0,4)
    and ((south=north and west=east) or (south<north and west<>east)));

create or replace function public.itinit_map_positions(p_id uuid, p_keys text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  delete from itinit_private.map_positions where found_at<now()-interval '30 days';
  return (select coalesce(jsonb_agg(jsonb_build_object('key',key,
      'spot',itinit_private.read_spot(south,west,north,east)) order by key),'[]')
    from itinit_private.map_positions where trip_id=p_id and key=any(p_keys));
end $$;

create or replace function public.itinit_keep_map_positions(p_id uuid, p_found jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip edit access required' using errcode='42501'; end if;
  if jsonb_array_length(p_found)>1000
    or (select count(*) from itinit_private.map_positions where trip_id=p_id)>5000 then
    raise exception 'Too many places' using errcode='22023'; end if;
  insert into itinit_private.map_positions(trip_id,key,south,west,north,east)
    select p_id,key,(spot->>'south')::float8,(spot->>'west')::float8,(spot->>'north')::float8,(spot->>'east')::float8
      from jsonb_to_recordset(p_found) r(key text,spot jsonb)
    on conflict (trip_id,key) do update set south=excluded.south,west=excluded.west,north=excluded.north,
      east=excluded.east,found_at=now();
end $$;

commit;
