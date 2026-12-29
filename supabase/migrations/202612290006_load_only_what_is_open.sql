begin;

-- A page names the trips it wants to open. The others come back with what a list of trips shows. It can
-- also ask about some trips only. An app from before this names no trips to open and gets every trip whole.
drop function public.itinit_load_trips(jsonb);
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

-- Interest in some activities, or in all of them.
drop function public.itinit_activity_interests(text);
create function public.itinit_activity_interests(p_id text,p_activities text[] default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip access required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('activityId',i.activity_id,'userId',i.account_id,
      'name',left(trim(person->>'name' || ' ' || (person->>'last')),80)) order by i.activity_id,i.account_id),'[]')
    from itinit_private.activity_interests i,itinit_private.person(i.account_id) person
    where i.trip_id=p_id and i.account_id in (select itinit_private.members(p_id))
      and (p_activities is null or i.activity_id=any(p_activities)));
end $$;

-- With p_alone it answers with that activity only. An app from before this gets all of them.
drop function public.itinit_set_activity_interest(text,text,boolean);
create function public.itinit_set_activity_interest(
  p_id text,p_activity_id text,p_interested boolean,p_alone boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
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
  return public.itinit_activity_interests(p_id,case when p_alone then array[p_activity_id] end);
end $$;

create or replace function itinit_private.signal_interest() returns trigger
language plpgsql security definer set search_path='' as $$
declare r itinit_private.activity_interests:=case when tg_op='DELETE' then old else new end;
begin
  perform realtime.send(jsonb_build_object('trip',r.trip_id,'activity',r.activity_id),'interest','itinit:' || m,true)
    from itinit_private.members(r.trip_id) m;
  return null;
end $$;

revoke all on function public.itinit_load_trips(jsonb,text[],text[]),
  public.itinit_activity_interests(text,text[]),
  public.itinit_set_activity_interest(text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.itinit_load_trips(jsonb,text[],text[]),
  public.itinit_activity_interests(text,text[]),
  public.itinit_set_activity_interest(text,text,boolean,boolean) to authenticated;

commit;
