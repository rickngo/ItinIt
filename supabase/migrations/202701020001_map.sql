-- Activities and places to stay remember which place on Google's map they are. Positions are kept for up to 30 days, as
-- Google requires, and every request to Google is counted so that the map can never cost money.
begin;

alter table itinit_private.activities add column place_id itinit_private.label check (length(place_id)<=500);

create or replace function itinit_private.read_activities(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'name',name,'kind',kind,'subcategory',subcategory,'region',region,'subRegion',sub_region,
      'address',address,'placeId',place_id,'website',website,'notes',notes,'suggestedDuration',suggested_duration,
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
      website,notes,suggested_duration,policy_in,policy_out,nightly_amount,nightly_currency,nightly_fees,
      cancellation_policy,itinerary_only)
    select key,id,revision,name,kind,subcategory,region,"subRegion",address,"placeId",website,notes,
        "suggestedDuration","policyIn","policyOut",("nightlyPrice"->>'amount')::numeric,"nightlyPrice"->>'currency',
        "nightlyPrice"->>'fees',"cancellationPolicy",coalesce("itineraryOnly",false)
      from jsonb_to_recordset(saved) r(id uuid,revision integer,name text,kind text,subcategory text,region text,
        "subRegion" text,address text,"placeId" text,website text,notes text,"suggestedDuration" integer,
        "policyIn" itinit_private.clock,"policyOut" itinit_private.clock,"nightlyPrice" jsonb,
        "cancellationPolicy" text,"itineraryOnly" boolean)
    on conflict (trip_id,id) do update set revision=excluded.revision,name=excluded.name,kind=excluded.kind,
      subcategory=excluded.subcategory,region=excluded.region,sub_region=excluded.sub_region,
      address=excluded.address,place_id=excluded.place_id,website=excluded.website,notes=excluded.notes,
      suggested_duration=excluded.suggested_duration,policy_in=excluded.policy_in,policy_out=excluded.policy_out,
      nightly_amount=excluded.nightly_amount,nightly_currency=excluded.nightly_currency,
      nightly_fees=excluded.nightly_fees,cancellation_policy=excluded.cancellation_policy,
      itinerary_only=excluded.itinerary_only;
$$;

-- The key is a place's ID, or a fingerprint of what somebody typed. Without a position, Google found no clear match.
create table itinit_private.map_positions(
  trip_id uuid not null references itinit_private.trips on delete cascade,
  key text not null check (length(key) between 1 and 500),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  found_at timestamptz not null default now(),
  primary key (trip_id,key),
  check ((latitude is null)=(longitude is null))
);
create index on itinit_private.map_positions(found_at);

create table itinit_private.map_requests(
  day date not null,
  kind text not null check (kind in ('map','suggestions','place')),
  account_id uuid not null references auth.users on delete cascade,
  requests integer not null check (requests>0),
  primary key (day,kind,account_id)
);
create index on itinit_private.map_requests(account_id);

-- Google starts a new day at midnight in California, and gives 10,000 of each kind a month without charge.
create function public.itinit_count_map_requests(p_kind text, p_wanted integer) returns integer
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  everyone constant integer:=300;
  each_person constant integer:=200;
  allowed integer;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('itinit map ' || p_kind));
  select least(p_wanted,everyone-coalesce(sum(requests),0),
      each_person-coalesce(sum(requests) filter (where account_id=who),0))
    into allowed from itinit_private.map_requests where day=today and kind=p_kind;
  if allowed is null or allowed<1 then return 0; end if;
  insert into itinit_private.map_requests as r values(today,p_kind,who,allowed)
    on conflict (day,kind,account_id) do update set requests=r.requests+excluded.requests;
  return allowed;
end $$;

create function public.itinit_map_positions(p_id uuid, p_keys text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  delete from itinit_private.map_positions where found_at<now()-interval '30 days';
  return (select coalesce(jsonb_agg(jsonb_build_object('key',key,'latitude',latitude,'longitude',longitude)
      order by key),'[]')
    from itinit_private.map_positions where trip_id=p_id and key=any(p_keys));
end $$;

create function public.itinit_keep_map_positions(p_id uuid, p_found jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip edit access required' using errcode='42501'; end if;
  if jsonb_array_length(p_found)>1000
    or (select count(*) from itinit_private.map_positions where trip_id=p_id)>5000 then
    raise exception 'Too many places' using errcode='22023'; end if;
  insert into itinit_private.map_positions(trip_id,key,latitude,longitude)
    select p_id,key,latitude,longitude
      from jsonb_to_recordset(p_found) r(key text,latitude double precision,longitude double precision)
    on conflict (trip_id,key) do update set latitude=excluded.latitude,longitude=excluded.longitude,found_at=now();
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc
    where pronamespace='public'::regnamespace and proname in (
      'itinit_count_map_requests','itinit_map_positions','itinit_keep_map_positions') loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to authenticated',f);
  end loop;
end $$;

commit;
