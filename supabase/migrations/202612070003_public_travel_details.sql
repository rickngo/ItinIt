begin;

-- Keep the public itinerary projection limited to fields travelers can see.
create or replace function public.itinit_read_link(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t itinit_private.trips; visible jsonb;
begin
 select * into t from itinit_private.trips where length(p_token)=64 and view_hash=sha256(convert_to(p_token,'UTF8'));
 if not found then return null;end if;
 if coalesce(t.document->>'schemaVersion','1')<>'2' then return public.itinit_read_legacy_link(p_token);end if;
 -- Build public rows from allowlisted fields. Undecided slots publish their label only.
 with rows as (select id,collection,data d from itinit_private.agenda_records where trip_id=t.id),
 v as (select id,d,coalesce(d#>>'{plan,activityId}',d#>>'{plan,primaryActivityId}') aid from rows where collection='visits'),
 ideas as (select id,d from rows where collection='dayIdeas' and d#>>'{placement,kind}'='day'),
 needed as (select aid id from v union select d->>'activityId' from ideas union select d->>'activityId' from rows where collection='stays'),
 public_activities as (
  select jsonb_build_object('id',r.id,'tripId',t.id,'revision',1,'name',d->>'name','kind',d->>'kind','regionId',null,'categoryIds',jsonb_build_array(),'address',coalesce(d->>'address','')) || jsonb_strip_nulls(jsonb_build_object('subcategory',d->>'subcategory')) x from rows r join needed n on r.id=n.id where r.collection='activities'
  union all select jsonb_build_object('id','public-choice-'||id,'tripId',t.id,'revision',1,'name',d#>>'{plan,label}','kind','activity','regionId',null,'categoryIds',jsonb_build_array()) from v where aid is null
 ), pub as (
 select jsonb_build_object('schemaVersion',2,'id',t.id,'title',t.document->'title','destination',t.document->'destination','startDate',t.document->'startDate','endDate',t.document->'endDate','timeZone',t.document->'timeZone',
 'activities',coalesce((select jsonb_agg(x) from public_activities),'[]'),
 'visits',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'time',d->'time','regionBlockId',d->'regionBlockId','plan',jsonb_build_object('kind','activity','activityId',coalesce(aid,'public-choice-'||id)),'bookings',jsonb_build_array()) ||
    case when d#>>'{route,from}' is not null and d#>>'{route,to}' is not null then
      jsonb_build_object('route',jsonb_build_object('from',d#>>'{route,from}','to',d#>>'{route,to}'))
    else '{}'::jsonb end) from v),'[]'),
 'dayIdeas',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'activityId',d->'activityId','order',d->'order','placement',d->'placement')) from ideas),'[]'),
 'stays',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'activityId',d->'activityId','checkIn',d->'checkIn','checkOut',d->'checkOut','bookings',jsonb_build_array())) from rows where collection='stays'),'[]'),
 'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'title',d->'title','regionId',d->'regionId','time',d->'time')) from rows where collection='blocks'),'[]'),
 'regions',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'tripId',t.id,'revision',1,'name',r.d->'name')) from rows r where collection='regions' and exists(select 1 from rows b where b.collection='blocks' and b.d->>'regionId'=r.id)),'[]'),'categories',jsonb_build_array()) x
 ) select x into visible from pub;
 return visible;
end $$;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;
commit;
