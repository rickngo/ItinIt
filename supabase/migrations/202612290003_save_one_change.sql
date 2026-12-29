begin;

-- A save used to compare and write the whole trip, and every member then loaded all of it. Now a save
-- names the records it changes. The database notes in which revision each record last changed, so it
-- can tell whether two people changed the same thing, and send members only what is new to them.

create table itinit_private.changes (
  trip_id text not null references itinit_private.trips on delete cascade,
  collection text not null,
  record_id text not null,
  revision integer not null,
  primary key (trip_id,collection,record_id)
);
alter table itinit_private.changes enable row level security;

-- Joining, traveler links and whole saves raise the revision without noting changes. The notes are
-- complete from changes_since, as long as the last revision was noted too. The size is never less
-- than the real one, so most saves don't have to measure the trip.
alter table itinit_private.trips
  add column changes_since integer not null default 0,
  add column noted_revision integer not null default 0,
  add column size_at_most integer not null default 0;

create function itinit_private.noted_since(t itinit_private.trips) returns integer
language sql immutable set search_path='' as $$
  select case when t.noted_revision=t.revision then t.changes_since else t.revision end
$$;

-- Reading all of a trip, or only the records with these IDs

create function itinit_private.read_visits(key text,only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'tripId',key,'revision',v.revision,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'notes',notes,'holds',nullif(holds,false),'parentId',parent_id,'pathId',path_id,
      'attendance',case when crossing or people.include is not null then jsonb_build_object(
        'include',coalesce(people.include,'[]'),'exclude',coalesce(people.exclude,'[]'),
        'crossing',nullif(crossing,false)) end))
    || jsonb_build_object('plan',case when label is null
        then jsonb_build_object('kind','activity','activityId',chosen_id)
        else jsonb_build_object('kind','choice','label',label,'primaryActivityId',chosen_id,
          'candidateActivityIds',(select jsonb_agg(o.activity_id order by o.position)
            from itinit_private.visit_options o where o.trip_id=key and o.visit_id=v.id)) end,
      'bookings',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('activityId',b.activity_id,
            'reference',b.reference,'zoneChosen',nullif(b.zone_chosen,false),'ticketTime',
            itinit_private.time_range(b.ticket_starts_at,b.ticket_start_zone,b.ticket_ends_at,b.ticket_end_zone,
              b.ticket_display_day))) order by b.position),'[]')
          from itinit_private.visit_bookings b where b.trip_id=key and b.visit_id=v.id))
    order by v.id),'[]')
  from itinit_private.visits v cross join lateral (
    select coalesce(jsonb_agg(traveler_id order by position) filter (where attends),
        case when count(*)>0 then '[]'::jsonb end) include,
      jsonb_agg(traveler_id order by position) filter (where not attends) exclude
    from itinit_private.visit_exceptions e where e.trip_id=key and e.visit_id=v.id) people
  where v.trip_id=key and (only_ids is null or v.id=any(only_ids))
$$;

create function itinit_private.read_stays(key text,only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',s.id,'tripId',key,'revision',s.revision,
      'checkIn',check_in,'checkOut',check_out,'arrival',to_char(arrival,'HH24:MI'),
      'departure',to_char(departure,'HH24:MI'),'notes',notes,
      'travelerIds',(select jsonb_agg(g.traveler_id order by g.position)
        from itinit_private.stay_guests g where g.trip_id=key and g.stay_id=s.id),
      'options',(select jsonb_agg(jsonb_build_object('activityId',o.activity_id,'deadline',o.deadline,
          'link',o.link,'notes',o.notes,'quote',case when o.quote_amount is not null then jsonb_build_object(
            'amount',o.quote_amount,'currency',o.quote_currency,'basis',o.quote_basis,'fees',o.quote_fees,
            'dates',jsonb_build_object('checkIn',o.quote_check_in,'checkOut',o.quote_check_out)) end)
          order by o.position)
        from itinit_private.stay_options o where o.trip_id=key and o.stay_id=s.id),
      'bookings',(select coalesce(jsonb_agg(jsonb_build_object('activityId',b.activity_id,'reference',b.reference,
          'reserved',case when b.reserved_check_in is not null then jsonb_build_object(
            'checkIn',b.reserved_check_in,'checkOut',b.reserved_check_out) end) order by b.position),'[]')
        from itinit_private.stay_bookings b where b.trip_id=key and b.stay_id=s.id)))
    || jsonb_build_object('primaryActivityId',chosen_id) order by s.id),'[]')
  from itinit_private.stays s where s.trip_id=key and (only_ids is null or s.id=any(only_ids))
$$;

create function itinit_private.read_journeys(key text,only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'tripId',key,'revision',j.revision,'legs',(
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.id,'type',l.type,'modeId',l.mode_id,
          'route',jsonb_build_object('from',l.route_from,'to',l.route_to),
          'time',itinit_private.time_range(l.starts_at,l.start_zone,l.ends_at,l.end_zone,l.display_day),
          'pending',case when l.departure_day is not null then jsonb_build_object('date',l.departure_day,
            'arrivalDate',l.arrival_day,'departureZone',l.departure_zone,'arrivalZone',l.arrival_zone) end,
          'travelerIds',(select jsonb_agg(p.traveler_id order by p.position)
            from itinit_private.leg_passengers p where p.trip_id=key and p.leg_id=l.id),
          'zoneAssumed',nullif(l.zone_assumed,false),'service',l.service,'seat',l.seat,
          'duration',l.duration,'notes',l.notes,
          'booking',case when l.booked then jsonb_build_object('reference',l.reference,'ticketTime',
            itinit_private.time_range(l.ticket_starts_at,l.ticket_start_zone,l.ticket_ends_at,l.ticket_end_zone,
              l.ticket_display_day)) end,
          'reservedRoute',case when l.reserved_from is not null
            then jsonb_build_object('from',l.reserved_from,'to',l.reserved_to) end)) order by l.position)
        from itinit_private.journey_legs l where l.trip_id=key and l.journey_id=j.id)) order by j.position),'[]')
  from itinit_private.journeys j where j.trip_id=key and (only_ids is null or j.id=any(only_ids))
$$;

create function itinit_private.read_splits(key text,only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'tripId',key,'revision',s.revision,'title',s.title,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'paths',(select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'travelerIds',(
          select jsonb_agg(m.traveler_id order by m.position) from itinit_private.path_travelers m
            where m.trip_id=key and m.split_id=s.id and m.path_id=p.id)) order by p.position)
        from itinit_private.split_paths p where p.trip_id=key and p.split_id=s.id)) order by s.position),'[]')
  from itinit_private.splits s where s.trip_id=key and (only_ids is null or s.id=any(only_ids))
$$;

create function itinit_private.document(t itinit_private.trips,only_ids text[]) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('schemaVersion',3,'id',t.id,'title',t.title,'destination',t.destination,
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
        'placement',case when day is not null then jsonb_build_object('kind','day','date',day)
          else jsonb_build_object('kind','parent','parentId',parent_id) end)) order by id),'[]')
      from itinit_private.day_ideas
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'nightOverrides',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'day',day,'travelerId',traveler_id,'status',status,'reason',reason)) order by id),'[]')
      from itinit_private.night_overrides
      where trip_id=t.id and (only_ids is null or id=any(only_ids))),
    'visits',itinit_private.read_visits(t.id,only_ids),
    'stays',itinit_private.read_stays(t.id,only_ids),
    'journeys',itinit_private.read_journeys(t.id,only_ids),
    'splits',itinit_private.read_splits(t.id,only_ids))
$$;

create or replace function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$ select itinit_private.document(t,null) $$;

-- Writing all of a trip, or only the records that a change names. The rows of a record belong to it, so
-- those that the change leaves out are deleted.
create function itinit_private.write_rows(target text,trip_key text,rows jsonb,owner_key text,owners text[]) returns void
language plpgsql set search_path='' as $$
declare
  keys text;
  changes text;
  written integer;
begin
  select string_agg(quote_ident(attname),',') filter (where in_key),
      string_agg(format('%1$I=excluded.%1$I',attname),',') filter (where not in_key)
    into keys,changes
    from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum>0,
      lateral (select a.attnum=any(i.indkey) in_key) k
    where i.indisprimary and i.indrelid=format('itinit_private.%I',target)::regclass;
  execute format($sql$
    with new as materialized (
      select n.* from itinit_private.list($2) r,
        jsonb_populate_record(null::itinit_private.%1$I,r || jsonb_build_object('trip_id',$1)) n
    ), gone as (
      delete from itinit_private.%1$I where trip_id=$1 and ($3 is null or %4$I=any($3))
        and (%2$s) not in (select %2$s from new)
    )
    insert into itinit_private.%1$I
      select * from new except select * from itinit_private.%1$I
        where trip_id=$1 and ($3 is null or %4$I=any($3))
      on conflict (%2$s) do update set %3$s
  $sql$,target,keys,changes,owner_key) using trip_key,rows,owners;
  execute format('select count(*) from itinit_private.%I where trip_id=$1 and ($2 is null or %I=any($2))',
    target,owner_key) into written using trip_key,owners;
  if written<>(select count(*) from itinit_private.list(rows)) then
    raise exception 'Duplicate record identity' using errcode='22023'; end if;
end $$;

create function itinit_private.names(value jsonb) returns text[]
language sql immutable set search_path='' as $$
  select case when value is not null then array(select jsonb_array_elements_text(value)) end
$$;

-- A record keeps its place in the list, and a new one goes last.
create function itinit_private.place(known integer,n bigint,last integer) returns integer
language sql immutable set search_path='' as $$ select coalesce(known,coalesce(last,0)+n::integer) $$;

create function itinit_private.write_trip(doc jsonb,only_ids jsonb) returns void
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

  if only_ids is null or only_ids ? 'splits' then
    owners:=itinit_private.names(only_ids->'splits');
    perform itinit_private.write_rows('splits',key,(
      select jsonb_agg(r || itinit_private.time_columns(r->'time') || jsonb_build_object('position',itinit_private.place(old.position,n,last)))
        from itinit_private.list(doc->'splits') with ordinality x(r,n)
          left join itinit_private.splits old on only_ids is not null and old.trip_id=key and old.id=r->>'id',
          (select max(position) last from itinit_private.splits where only_ids is not null and trip_id=key) others),'id',owners);
    perform itinit_private.write_rows('split_paths',key,(
      select jsonb_agg(p || jsonb_build_object('split_id',s->'id','position',n))
        from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') with ordinality x(p,n)),'split_id',owners);
    perform itinit_private.write_rows('path_travelers',key,(
      select jsonb_agg(jsonb_build_object('split_id',s->'id','path_id',p->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p,
          itinit_private.list(p->'travelerIds') with ordinality x(person,n)),'split_id',owners);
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
          'parent_id',case r#>>'{placement,kind}' when 'parent' then r#>'{placement,parentId}' end))
        from itinit_private.list(doc->'dayIdeas') r),'id',owners);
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

  if only_ids is null or only_ids ? 'journeys' then
    owners:=itinit_private.names(only_ids->'journeys');
    perform itinit_private.write_rows('journeys',key,(
      select jsonb_agg(r || jsonb_build_object('position',itinit_private.place(old.position,n,last)))
        from itinit_private.list(doc->'journeys') with ordinality x(r,n)
          left join itinit_private.journeys old on only_ids is not null and old.trip_id=key and old.id=r->>'id',
          (select max(position) last from itinit_private.journeys where only_ids is not null and trip_id=key) others),'id',owners);
    perform itinit_private.write_rows('journey_legs',key,(
      select jsonb_agg(l || itinit_private.time_columns(l->'time')
          || itinit_private.time_columns(l#>'{booking,ticketTime}','ticket_') || jsonb_build_object(
          'journey_id',r->'id','position',n,'mode_id',l->'modeId',
          'route_from',l#>'{route,from}','route_to',l#>'{route,to}',
          'departure_day',l#>'{pending,date}','departure_zone',l#>'{pending,departureZone}',
          'arrival_day',l#>'{pending,arrivalDate}','arrival_zone',l#>'{pending,arrivalZone}',
          'zone_assumed',coalesce(l->'zoneAssumed','false'),'for_everyone',not l ? 'travelerIds',
          'booked',l ? 'booking','reference',l#>'{booking,reference}',
          'reserved_from',l#>'{reservedRoute,from}','reserved_to',l#>'{reservedRoute,to}'))
        from itinit_private.list(doc->'journeys') r,itinit_private.list(r->'legs') with ordinality x(l,n)),'journey_id',owners);
    perform itinit_private.write_rows('leg_passengers',key,(
      select jsonb_agg(jsonb_build_object('leg_id',l->'id','traveler_id',person,'position',n))
        from itinit_private.list(doc->'journeys') r,itinit_private.list(r->'legs') l,
          itinit_private.list(l->'travelerIds') with ordinality x(person,n)),'leg_id',case when only_ids is not null then array(
        select l->>'id' from itinit_private.list(doc->'journeys') r,itinit_private.list(r->'legs') l) end);
  end if;

  if only_ids is null or only_ids ? 'nightOverrides' then
    owners:=itinit_private.names(only_ids->'nightOverrides');
    perform itinit_private.write_rows('night_overrides',key,(
      select jsonb_agg(r || jsonb_build_object('traveler_id',r->'travelerId'))
        from itinit_private.list(doc->'nightOverrides') r),'id',owners);
  end if;
end $$;

create or replace function itinit_private.write_trip(doc jsonb) returns void
language sql set search_path='' as $$ select itinit_private.write_trip(doc,null) $$;

-- Saving a change: {"details":{"title":…},"records":{"visits":{"saved":[…],"removed":["id"]}}}

create function itinit_private.changed_records(change jsonb)
returns table(collection text,id text,data jsonb)
language sql immutable set search_path='' as $$
  select k,r->>'id',r from jsonb_object_keys(change->'records') k,itinit_private.list(change#>array['records',k,'saved']) r
  union all select k,r#>>'{}',null
    from jsonb_object_keys(change->'records') k,itinit_private.list(change#>array['records',k,'removed']) r
  union all select 'details',k,null from jsonb_object_keys(change->'details') k
$$;

-- Whether one change can depend on another, by what they touch. People, separate plans and the dates of
-- the trip decide who does what and when, and transport decides the clock.
create function itinit_private.depends(a_collection text,a_id text,b_collection text,b_id text) returns boolean
language sql immutable set search_path='' as $$
  select a_id=b_id
    or (a_collection='modes' and b_collection='modes')
    or (a_collection='journeys' and b_collection in ('journeys','visits'))
    or ((a_collection in ('travelers','splits') or a_id in ('startDate','endDate','timeZone'))
      and b_collection not in ('activities','modes') and b_id not in ('title','destination'))
$$;

-- Whether a change that started from an older revision touches what others changed since. The app then
-- merges the two or asks. Visits at the same time count, because the traveler may not know they overlap.
create function itinit_private.overtaken(key text,known integer,change jsonb) returns boolean
language sql stable set search_path='' as $$
  with mine as materialized (
    select * from itinit_private.changed_records(change)
  ), theirs as materialized (
    select collection,record_id id from itinit_private.changes where trip_id=key and revision>known
  ), mine_placed as (
    select id,coalesce(data->>'parentId',data#>>'{placement,parentId}') parent_id,
      (data#>>'{time,start,instant}')::timestamptz starts_at,(data#>>'{time,end,instant}')::timestamptz ends_at
    from mine where collection in ('visits','dayIdeas')
  ), their_placed as (
    select v.id,parent_id,starts_at,ends_at from itinit_private.visits v join theirs using (id) where trip_id=key
    union all select i.id,parent_id,null,null from itinit_private.day_ideas i join theirs using (id) where trip_id=key
  )
  select exists(select from mine m,theirs o where itinit_private.depends(m.collection,m.id,o.collection,o.id)
      or itinit_private.depends(o.collection,o.id,m.collection,m.id))
    or exists(select from mine_placed m,their_placed o where m.starts_at<o.ends_at and o.starts_at<m.ends_at)
    or exists(select from mine_placed m join theirs o on o.id=m.parent_id)
    or exists(select from their_placed o join mine m on m.id=o.parent_id)
$$;

create function itinit_private.apply_change(t itinit_private.trips,change jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','splits','visits','dayIdeas','stays',
    'journeys','nightOverrides'];
  since integer:=itinit_private.noted_since(t);
  complete boolean:=t.noted_revision=t.revision;
  size integer:=t.size_at_most+length(change::text);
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

  doc:=jsonb_build_object('schemaVersion',3,'id',t.id,'title',t.title,'destination',t.destination,
      'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone)
    || coalesce(change->'details','{}')
    || (select jsonb_object_agg(k,coalesce(change#>array['records',k,'saved'],'[]')) from unnest(lists) k);
  select coalesce(jsonb_object_agg(collection,ids),'{}') into touched from (
    select collection,jsonb_agg(id) ids from itinit_private.changed_records(change)
      where collection<>'details' group by collection) k;
  perform itinit_private.check_document(doc);
  perform itinit_private.write_trip(doc,touched);

  select * into strict t from itinit_private.trips where id=t.id;
  if not complete or size>2000000 then size:=length(itinit_private.document(t)::text); end if;
  if size>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;

  if not complete then delete from itinit_private.changes where trip_id=t.id; end if;
  insert into itinit_private.changes(trip_id,collection,record_id,revision)
    select distinct t.id,collection,id,t.revision+1 from itinit_private.changed_records(change)
    on conflict (trip_id,collection,record_id) do update set revision=excluded.revision;
  update itinit_private.trips
    set revision=revision+1,noted_revision=revision+1,changes_since=since,size_at_most=size where id=t.id;
  return itinit_private.check_trip(t.id);
end $$;

-- What changed in a trip since a revision: the IDs, and those records that are still there.
create function itinit_private.news(t itinit_private.trips,known integer) returns jsonb
language sql stable set search_path='' as $$
  select itinit_private.membership(t) || jsonb_build_object('since',known,'changed',to_jsonb(ids),
      'news',itinit_private.document(t,ids))
    from (select coalesce(array_agg(distinct record_id) filter (where collection<>'details'),'{}') ids
      from itinit_private.changes where trip_id=t.id and revision>known) found
$$;

-- Answers "saved": false when others changed something that this change depends on, or when it no longer
-- fits what they saved. With p_exact, any newer revision counts.
create function public.itinit_save_change(p_id text,p_revision integer,p_change jsonb,p_exact boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  newer boolean:=t.revision is distinct from p_revision;
  refused constant jsonb:='{"saved":false}';
begin
  if newer and ((p_revision between itinit_private.noted_since(t) and t.revision) is not true or p_exact
    or itinit_private.overtaken(p_id,p_revision,p_change)) then return refused; end if;
  begin
    t:=itinit_private.apply_change(t,p_change);
  exception when data_exception or integrity_constraint_violation then
    if newer then return refused; end if;
    raise;
  end;
  return itinit_private.news(t,p_revision) || '{"saved":true}';
end $$;

-- The caller names the revision of each trip they already have. The same revision comes back without
-- plans, and an older one with what changed since. An app from before this names none and gets everything.
create or replace function public.itinit_load_trips(p_known jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(case
      when known=t.revision then itinit_private.membership(t) || jsonb_build_object('id',t.id)
      when known between itinit_private.noted_since(t) and t.revision then itinit_private.news(t,known)
      else itinit_private.workspace(t) end order by t.created_at,t.id),'[]')
    from itinit_private.trips t,lateral (select (p_known->>t.id)::integer known) k
    where t.id in (select itinit_private.trips_of(auth.uid())));
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid from pg_catalog.pg_proc
    where pronamespace='itinit_private'::regnamespace or proname='itinit_save_change' loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
  end loop;
end $$;
grant execute on function public.itinit_save_change(text,integer,jsonb,boolean) to authenticated;

commit;
