begin;

-- Keep the existing membership, revision and split checks under the same lock.
alter function public.itinit_save_trip(jsonb,integer) rename to save_trip_with_splits;
alter function public.save_trip_with_splits(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.save_trip_with_splits(jsonb,integer) from public,anon,authenticated;

create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  doc jsonb;
  s jsonb;
  candidates text[];
  guests text[];
  nights jsonb;
begin
  if p_revision is not null and not p_trip ? 'nightOverrides' then
    select document->'nightOverrides' into nights from itinit_private.trips where id=p_trip->>'id' for update;
  end if;
  p_trip := p_trip || jsonb_build_object('nightOverrides',coalesce(p_trip->'nightOverrides',nights,'[]'::jsonb));
  result := itinit_private.save_trip_with_splits(p_trip,p_revision);
  doc := result->'trip';
  for s in select value from jsonb_array_elements(doc->'stays') loop
    select array_agg(o->>'activityId') into candidates from jsonb_array_elements(
      coalesce(s->'options',jsonb_build_array(s))) o;
    if candidates is null or not coalesce(s->>'activityId'=any(candidates),false)
      or cardinality(candidates) <> (select count(distinct id) from unnest(candidates) id)
      or (s->>'comparing'='true' and cardinality(candidates)<2)
      or exists(select 1 from unnest(candidates) id where not exists(
        select 1 from jsonb_array_elements(doc->'activities') a where a->>'id'=id and a->>'kind'='hotel'))
      or exists(select 1 from jsonb_array_elements(s->'bookings') b where not coalesce(b->>'activityId'=any(candidates),false))
      or (s->>'checkIn')::date is null or (s->>'checkOut')::date is null
      or (s->>'checkIn')::date < (doc->>'startDate')::date or (s->>'checkOut')::date > (doc->>'endDate')::date + 1
      or (s->>'checkIn')::date >= (s->>'checkOut')::date then
      raise exception 'Invalid stay or hotel reference' using errcode='22023';
    end if;
    if s ? 'travelerIds' then
      select array_agg(id) into guests from jsonb_array_elements_text(s->'travelerIds') id;
      if guests is null or cardinality(guests) <> (select count(distinct id) from unnest(guests) id)
        or exists(select 1 from unnest(guests) id where not exists(
          select 1 from jsonb_array_elements(doc->'travelers') t where t->>'id'=id)) then
        raise exception 'Invalid stay guests' using errcode='22023';
      end if;
    end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(doc->'nightOverrides') n where
    n->>'tripId' is distinct from doc->>'id' or coalesce(n->>'id','')='' or coalesce((n->>'revision')::integer,0)<1
    or coalesce(n->>'status','') not in ('No accommodation needed','Needs accommodation','In transit')
    or n->>'day' is null or (n->>'day')::date not between (doc->>'startDate')::date and (doc->>'endDate')::date
    or (n ? 'travelerId' and not exists(select 1 from jsonb_array_elements(doc->'travelers') t where t->>'id'=n->>'travelerId')))
    or exists(select 1 from jsonb_array_elements(doc->'nightOverrides') n group by n->>'day',n->>'travelerId' having count(*)>1)
    or exists(select 1 from jsonb_array_elements(doc->'nightOverrides') n group by n->>'id' having count(*)>1)
    then raise exception 'Invalid overnight override' using errcode='22023';
  end if;
  return result;
end $$;
revoke all on function public.itinit_save_trip(jsonb,integer) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer) to authenticated;

-- Replace just the private projection used by the anonymous group reader.
-- Undecided stays publish a synthetic label, never a candidate hotel or address.
create or replace function itinit_private.itinit_read_link(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t itinit_private.trips; visible jsonb;
begin
 select * into t from itinit_private.trips where length(p_token)=64 and view_hash=sha256(convert_to(p_token,'UTF8'));
 if not found then return null;end if;
 if coalesce(t.document->>'schemaVersion','1')<>'2' then return public.itinit_read_legacy_link(p_token);end if;
 -- Build public rows from allowlisted fields. Undecided slots publish their label only.
 with rows as (select id,collection,data d from itinit_private.agenda_records where trip_id=t.id),
 v as (select id,d,coalesce(d#>>'{plan,activityId}',d#>>'{plan,primaryActivityId}') aid from rows where collection='visits'),
 ideas as (select id,d from rows where collection='dayIdeas' and d#>>'{placement,kind}'='day'),
 nights as (select id,d,case when d->>'comparing'='true' then 'public-stay-'||id else d->>'activityId' end aid
   from rows where collection='stays'),
 needed as (select aid id from v union select d->>'activityId' from ideas union select aid from nights where d->>'comparing' is distinct from 'true'),
 public_activities as (
  select jsonb_build_object('id',r.id,'tripId',t.id,'revision',1,'name',d->>'name','kind',d->>'kind','regionId',null,'categoryIds',jsonb_build_array(),'address',coalesce(d->>'address','')) || jsonb_strip_nulls(jsonb_build_object('subcategory',d->>'subcategory')) x from rows r join needed n on r.id=n.id where r.collection='activities'
  union all select jsonb_build_object('id','public-choice-'||id,'tripId',t.id,'revision',1,'name',d#>>'{plan,label}','kind','activity','regionId',null,'categoryIds',jsonb_build_array()) from v where aid is null
  union all select jsonb_build_object('id',aid,'tripId',t.id,'revision',1,
    'name','Comparing · '||jsonb_array_length(d->'options')||' options','kind','hotel','regionId',null,
    'categoryIds',jsonb_build_array()) from nights where d->>'comparing'='true'
 ), pub as (
 select jsonb_build_object('schemaVersion',2,'id',t.id,'title',t.document->'title','destination',t.document->'destination','startDate',t.document->'startDate','endDate',t.document->'endDate','timeZone',t.document->'timeZone',
 'activities',coalesce((select jsonb_agg(x) from public_activities),'[]'),
 'visits',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'time',d->'time','regionBlockId',d->'regionBlockId','plan',jsonb_build_object('kind','activity','activityId',coalesce(aid,'public-choice-'||id)),'bookings',jsonb_build_array()) ||
    case when d#>>'{route,from}' is not null and d#>>'{route,to}' is not null then
      jsonb_build_object('route',jsonb_build_object('from',d#>>'{route,from}','to',d#>>'{route,to}'))
    else '{}'::jsonb end) from v),'[]'),
 'dayIdeas',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'activityId',d->'activityId','order',d->'order','placement',d->'placement')) from ideas),'[]'),
 'stays',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'activityId',aid,'checkIn',d->'checkIn','checkOut',d->'checkOut','bookings',jsonb_build_array())) from nights),'[]'),
 'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'title',d->'title','regionId',d->'regionId','time',d->'time')) from rows where collection='blocks'),'[]'),
 'regions',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'tripId',t.id,'revision',1,'name',r.d->'name')) from rows r where collection='regions' and exists(select 1 from rows b where b.collection='blocks' and b.d->>'regionId'=r.id)),'[]'),'categories',jsonb_build_array()) x
 ) select x into visible from pub;
 return visible;
end $$;
revoke all on function itinit_private.itinit_read_link(text) from public,anon,authenticated;
commit;
