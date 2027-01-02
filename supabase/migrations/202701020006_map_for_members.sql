-- Requests to Google are counted only for people on the trip, so nobody else can use them up. Reading positions no longer
-- deletes old ones of every trip. A daily job does, and a position found 29 days ago counts as old, so that none is kept
-- for longer than the 30 days that Google allows.
begin;

drop function public.itinit_count_map_requests(text,integer);
create function public.itinit_count_map_requests(p_id uuid, p_kind text, p_wanted integer) returns integer
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  everyone_a_month constant integer:=7000;
  everyone_a_day constant integer:=1500;
  each_person_a_day constant integer:=750;
  allowed integer;
begin
  if (who in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('itinit map ' || p_kind));
  select least(p_wanted,everyone_a_month-coalesce(sum(requests),0),
      everyone_a_day-coalesce(sum(requests) filter (where day=today),0),
      each_person_a_day-coalesce(sum(requests) filter (where day=today and account_id=who),0))
    into allowed from itinit_private.map_requests where day>=date_trunc('month',today)::date and kind=p_kind;
  if allowed is null or allowed<1 then return 0; end if;
  insert into itinit_private.map_requests as r values(today,p_kind,who,allowed)
    on conflict (day,kind,account_id) do update set requests=r.requests+excluded.requests;
  return allowed;
end $$;
revoke all on function public.itinit_count_map_requests(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.itinit_count_map_requests(uuid,text,integer) to authenticated;

create function itinit_private.positions_kept() returns interval
language sql immutable set search_path='' as $$ select make_interval(days=>29) $$;

create or replace function public.itinit_map_positions(p_id uuid, p_keys text[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('key',key,
      'spot',itinit_private.read_spot(south,west,north,east)) order by key),'[]')
    from itinit_private.map_positions where trip_id=p_id and key=any(p_keys)
      and found_at>=now()-itinit_private.positions_kept());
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
    select distinct on (key) p_id,key,(spot->>'south')::float8,(spot->>'west')::float8,(spot->>'north')::float8,(spot->>'east')::float8
      from jsonb_to_recordset(p_found) r(key text,spot jsonb) order by key
    on conflict (trip_id,key) do update set south=excluded.south,west=excluded.west,north=excluded.north,
      east=excluded.east,found_at=now();
end $$;

select cron.schedule('itinit-old-positions','0 10 * * *',
  'delete from itinit_private.map_positions where found_at<now()-itinit_private.positions_kept()');

commit;
