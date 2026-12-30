-- An Anytime item can be for some travelers. Possible stops inside a parent activity stay for everyone.
begin;

alter table itinit_private.day_ideas add column for_everyone boolean not null default true;
alter table itinit_private.day_ideas alter column for_everyone drop default,
  add constraint day_ideas_travelers_check check (for_everyone or day is not null);

create table itinit_private.idea_travelers (
  trip_id text not null references itinit_private.trips on delete cascade,
  idea_id text not null,
  traveler_id text not null,
  position integer not null,
  primary key (trip_id,idea_id,traveler_id),
  foreign key (trip_id,idea_id) references itinit_private.day_ideas on delete cascade deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);
alter table itinit_private.idea_travelers enable row level security;

create or replace function itinit_private.document(t itinit_private.trips, only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('schemaVersion',5,'id',t.id,'title',t.title,'destination',t.destination,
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
        'placement',case when day is not null then jsonb_build_object('kind','day','date',day,'zone',zone,
            'travelerIds',(select jsonb_agg(p.traveler_id order by p.position)
              from itinit_private.idea_travelers p where p.trip_id=t.id and p.idea_id=i.id))
          else jsonb_build_object('kind','parent','parentId',parent_id) end)) order by id),'[]')
      from itinit_private.day_ideas i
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
          'zone',case r#>>'{placement,kind}' when 'day' then r#>'{placement,zone}' end,
          'parent_id',case r#>>'{placement,kind}' when 'parent' then r#>'{placement,parentId}' end,
          'for_everyone',not r->'placement' ? 'travelerIds'))
        from itinit_private.list(doc->'dayIdeas') r),'id',owners);
    perform itinit_private.write_rows('idea_travelers',key,(
      select jsonb_agg(jsonb_build_object('idea_id',r->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'dayIdeas') r,
          itinit_private.list(r#>'{placement,travelerIds}') with ordinality x(person,n)),'idea_id',owners);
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

create or replace function itinit_private.check_document(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','separatePlans','visits','dayIdeas','stays',
    'transport','nightOverrides'];
begin
  if doc->>'schemaVersion' is distinct from '5' then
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
  if exists(select from itinit_private.day_ideas i where trip_id=t.id and for_everyone=exists(
    select from itinit_private.idea_travelers p where p.trip_id=t.id and p.idea_id=i.id)) then
    raise exception 'Invalid idea travelers' using errcode='22023'; end if;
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

  doc:=jsonb_build_object('schemaVersion',5,'id',t.id,'title',t.title,'destination',t.destination,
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

create or replace function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'schemaVersion',5,'id',t.id,'title',t.title,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone,
    'activities',itinit_private.public_activities(t.id),
    'modes',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'name',name,'type',type)) order by id),'[]')
      from itinit_private.transport_modes m where trip_id=t.id and exists(select from itinit_private.transport_legs l
        where l.trip_id=t.id and l.mode_id=m.id and l.starts_at is not null)),
    'visits',itinit_private.public_visits(t.id),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'activityId',activity_id,'order',sort,'placement',jsonb_strip_nulls(jsonb_build_object('kind','day','date',day,'zone',zone))) order by id),'[]')
      from itinit_private.day_ideas where trip_id=t.id and day is not null),
    'stays',itinit_private.public_stays(t.id),
    'transport',itinit_private.public_transport(t.id),
    'travelers',jsonb_build_array(),'separatePlans',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
    'plans',itinit_private.public_plans(t),
    'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

commit;
