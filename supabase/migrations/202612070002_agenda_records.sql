begin;

-- Each object has its own row and revision. Trip membership and link lifetime
-- remain attached to the parent trip. Old documents upgrade on their next save.
create table itinit_private.agenda_records (
 trip_id text not null references itinit_private.trips(id) on delete cascade,
 id text not null,
 collection text not null check (collection in ('activities','dayIdeas','visits','blocks','stays','regions','categories')),
 data jsonb not null,
 primary key (trip_id,id),
 check (jsonb_typeof(data)='object' and data->>'tripId'=trip_id and data->>'id'=id and (data->>'revision')::integer>=1)
);
alter table itinit_private.agenda_records enable row level security;

create function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
 select case when t.document->>'schemaVersion'='2' then t.document || (
 select jsonb_object_agg(k,coalesce((select jsonb_agg(r.data order by r.id)
 from itinit_private.agenda_records r where r.trip_id=t.id and r.collection=k),'[]')) from
 unnest(array['activities','dayIdeas','visits','blocks','stays','regions','categories']) k)
 else t.document end
$$;

create or replace function public.itinit_load_trips() returns jsonb
language plpgsql security definer set search_path='' as $$
declare account uuid:=auth.uid(); verified_email text;
begin
 if account is null then raise exception 'Sign in required' using errcode='42501'; end if;
 select lower(email) into verified_email from auth.users where id=account and email_confirmed_at is not null;
 update itinit_private.editors e set account_id=account where e.account_id is null and e.email=verified_email
 and not exists(select 1 from itinit_private.editors a where a.trip_id=e.trip_id and a.account_id=account);
 return (select coalesce(jsonb_agg(jsonb_build_object('trip',itinit_private.document(t),'revision',t.revision,'role',
 case when t.owner_id=account then 'owner' else 'editor' end) order by t.created_at,t.id),'[]') from itinit_private.trips t
 where t.owner_id=account or exists(select 1 from itinit_private.editors e where e.trip_id=t.id and e.account_id=account));
end $$;

create or replace function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 who uuid:=auth.uid(); key text:=p_trip->>'id'; current_trip itinit_private.trips;
 kinds text[]:=array['activities','dayIdeas','visits','blocks','stays','regions','categories']; k text;
 rec jsonb; members jsonb; planned jsonb; candidate text; primary_id text; metadata jsonb;
begin
 if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if key is null or coalesce(p_trip->>'schemaVersion','')<>'2' or nullif(trim(p_trip->>'title'),'') is null
 then raise exception 'Invalid trip' using errcode='22023'; end if;
 metadata:=p_trip-kinds;
 if p_revision is null then
  insert into itinit_private.trips(id,owner_id,document) values(key,who,metadata) on conflict do nothing returning * into current_trip;
  if not found then raise exception 'Trip changed' using errcode='40001'; end if;
 else
  select * into current_trip from itinit_private.trips where id=key for update;
  if not found or (current_trip.owner_id<>who and not exists(select 1 from itinit_private.editors e where e.trip_id=key and e.account_id=who)) then raise exception 'Trip edit access required' using errcode='42501'; end if;
  if current_trip.revision<>p_revision then raise exception 'Trip changed' using errcode='40001'; end if;
  update itinit_private.trips set document=metadata,revision=revision+1 where id=key returning * into current_trip;
 end if;

 if (select count(*)<>count(distinct r->>'id') from unnest(kinds) x cross join lateral jsonb_array_elements(p_trip->x) r)
 then raise exception 'Duplicate record identity' using errcode='22023';end if;
 foreach k in array kinds loop
  if jsonb_typeof(p_trip->k) is distinct from 'array' then raise exception 'Expected record array' using errcode='22023';end if;
  for rec in select value from jsonb_array_elements(p_trip->k) loop
   if rec->>'tripId' is distinct from key or nullif(rec->>'id','') is null or (rec->>'revision') is null then raise exception 'Invalid record identity' using errcode='22023';end if;
  end loop;
  delete from itinit_private.agenda_records a where a.trip_id=key and a.collection=k
  and not exists(select 1 from jsonb_array_elements(p_trip->k) r where r->>'id'=a.id);
 end loop;
 foreach k in array kinds loop
  insert into itinit_private.agenda_records as a(trip_id,id,collection,data)
  select key,r->>'id',k,r from jsonb_array_elements(p_trip->k) r
  on conflict(trip_id,id) do update set data=excluded.data where a.collection=excluded.collection and a.data is distinct from excluded.data;
 end loop;

 -- Check relationships inside this trip before committing the entire edit.
 for rec in select value from jsonb_array_elements(p_trip->'visits') union all select value from jsonb_array_elements(p_trip->'blocks') loop
  if nullif(rec#>>'{time,start,instant}','') is null or nullif(rec#>>'{time,end,instant}','') is null
   or (rec#>>'{time,start,instant}')::timestamptz >= (rec#>>'{time,end,instant}')::timestamptz then raise exception 'Invalid time range' using errcode='22023';end if;
 end loop;
 for rec in select value from jsonb_array_elements(p_trip->'visits') loop
  planned:=rec->'plan';
  if planned->>'kind'='choice' then
   members:=planned->'candidateActivityIds';primary_id:=planned->>'primaryActivityId';
   if jsonb_array_length(members)=0 or (primary_id is not null and not (members ? primary_id)) then raise exception 'Invalid primary choice' using errcode='22023';end if;
  elsif planned->>'kind'='activity' then members:=jsonb_build_array(planned->>'activityId');
  else raise exception 'Invalid visit plan' using errcode='22023';end if;
  for candidate in select jsonb_array_elements_text(members) loop
   if not exists(select 1 from itinit_private.agenda_records a where a.trip_id=key and a.collection='activities' and a.id=candidate) then raise exception 'Unknown activity' using errcode='22023';end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(rec->'bookings') b where not (members ? (b->>'activityId'))) then raise exception 'Invalid booking' using errcode='22023';end if;
 end loop;
 if exists(with refs as (
  select r->>'regionId' id,'regions' c from jsonb_array_elements(p_trip->'activities') r
  union all select jsonb_array_elements_text(r->'categoryIds'),'categories' from jsonb_array_elements(p_trip->'activities') r
  union all select r->>'regionId','regions' from jsonb_array_elements(p_trip->'blocks') r
  union all select r->>'regionBlockId','blocks' from jsonb_array_elements(p_trip->'visits') r
  union all select r#>>'{placement,blockId}','blocks' from jsonb_array_elements(p_trip->'dayIdeas') r
  union all select r->>'activityId','activities' from jsonb_array_elements(p_trip->'dayIdeas') r
  union all select r->>'activityId','activities' from jsonb_array_elements(p_trip->'stays') r
 ) select 1 from refs where refs.id is not null and not exists(select 1 from itinit_private.agenda_records a where a.trip_id=key and a.id=refs.id and a.collection=refs.c))
 then raise exception 'Unknown trip record' using errcode='22023';end if;
 return jsonb_build_object('trip',itinit_private.document(current_trip),'revision',current_trip.revision,'role',case when who=current_trip.owner_id then 'owner' else 'editor' end);
end $$;

alter function public.itinit_read_link(text) rename to itinit_read_legacy_link;
revoke all on function public.itinit_read_legacy_link(text) from public, anon, authenticated;
create function public.itinit_read_link(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
  select jsonb_build_object('id',r.id,'tripId',t.id,'revision',1,'name',d->>'name','kind',d->>'kind','regionId',null,'categoryIds',jsonb_build_array(),'address',coalesce(d->>'address','')) x from rows r join needed n on r.id=n.id where r.collection='activities'
  union all select jsonb_build_object('id','public-choice-'||id,'tripId',t.id,'revision',1,'name',d#>>'{plan,label}','kind','activity','regionId',null,'categoryIds',jsonb_build_array()) from v where aid is null
 ), pub as (
 select jsonb_build_object('schemaVersion',2,'id',t.id,'title',t.document->'title','destination',t.document->'destination','startDate',t.document->'startDate','endDate',t.document->'endDate','timeZone',t.document->'timeZone',
 'activities',coalesce((select jsonb_agg(x) from public_activities),'[]'),
 'visits',coalesce((select jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,'time',d->'time','regionBlockId',d->'regionBlockId','plan',jsonb_build_object('kind','activity','activityId',coalesce(aid,'public-choice-'||id)),'bookings',jsonb_build_array())) from v),'[]'),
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
