-- Every ID is a real UUID, a change is saved and sent in one form, and each kind of record has its own plain queries.
begin;

-- Everything below either takes IDs as text or is replaced.
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace='itinit_private'::regnamespace and proname in (
      'add_traveler','apply_change','changed_records','check_document','check_ids','check_separate_plans','check_stays',
      'check_transport','check_trip','check_visits','clock_traveler','create_trip','depends','differences','document',
      'has_booking','ids','lock_trip','members','membership','names','news','noted_since','overtaken','place',
      'public_activities','public_legs','public_plans','public_stays','public_transport','public_visits',
      'raise_revision','read_separate_plans','read_stays','read_transport','read_visits','replace_trip','require_owner',
      'signal','time_columns','trips_of','update_trip','workspace','write_rows','write_trip')
    or pronamespace='public'::regnamespace and proname in (
      'itinit_activity_interests','itinit_assign_traveler','itinit_change_invite_link','itinit_change_traveler',
      'itinit_change_view_link','itinit_delete_trip','itinit_invite_link','itinit_join_trip','itinit_leave_trip',
      'itinit_load_trip','itinit_load_trips','itinit_remove_editor','itinit_save_change','itinit_save_trip',
      'itinit_send_feedback','itinit_set_activity_interest','itinit_view_link')
  loop execute format('drop function %s',f); end loop;
end $$;

drop table itinit_private.changes;

alter table itinit_private.visit_options add column chosen boolean not null default false;
alter table itinit_private.stay_options add column chosen boolean not null default false;
update itinit_private.visit_options o set chosen=true from itinit_private.visits v
  where v.trip_id=o.trip_id and v.id=o.visit_id and v.chosen_id=o.activity_id;
update itinit_private.stay_options o set chosen=true from itinit_private.stays s
  where s.trip_id=o.trip_id and s.id=o.stay_id and s.chosen_id=o.activity_id;
alter table itinit_private.visit_options alter column chosen drop default;
alter table itinit_private.stay_options alter column chosen drop default;
alter table itinit_private.visits drop column chosen_id;
alter table itinit_private.stays drop column chosen_id, drop column for_everyone;
alter table itinit_private.transport_legs drop column for_everyone;
alter table itinit_private.day_ideas drop column for_everyone;
alter table itinit_private.trips drop column noted_revision;

-- An ID that isn’t a UUID yet gets a new one, and every link to it follows.
do $$
declare
  c record;
  links text[]:='{}';
  link text;
begin
  for c in select conname,conrelid::regclass::text owner,pg_get_constraintdef(oid) definition from pg_constraint
    where contype='f' and connamespace='itinit_private'::regnamespace and confrelid<>'auth.users'::regclass
  loop
    links:=links || format('alter table %s add constraint %I %s',c.owner,c.conname,c.definition);
    execute format('alter table %s drop constraint %I',c.owner,c.conname);
  end loop;

  create temp table old_ids(trip_id text,id text,primary key(trip_id,id)) on commit drop;
  create temp view id_columns as
    select attrelid::regclass::text owner,attname name from pg_attribute a join pg_class t on t.oid=attrelid
      where relnamespace='itinit_private'::regnamespace and relkind='r' and attnum>0 and not attisdropped
        and (attname='id' or attname like '%\_id') and atttypid<>'uuid'::regtype;

  for c in select * from id_columns where owner not in ('itinit_private.trips','itinit_private.feedback')
    and name<>'trip_id' loop
    execute format('insert into old_ids select trip_id,%I from %s where %1$I is not null on conflict do nothing',
      c.name,c.owner);
  end loop;
  insert into old_ids select '',id from itinit_private.trips;
  create temp table new_ids on commit drop as select trip_id,id,gen_random_uuid()::text new_id from old_ids
    where id !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
  for c in select * from id_columns where owner not in ('itinit_private.trips','itinit_private.feedback')
    and name<>'trip_id' loop
    execute format('update %s t set %I=n.new_id from new_ids n where n.trip_id=t.trip_id and n.id=t.%2$I',
      c.owner,c.name);
  end loop;
  for c in select * from id_columns where owner='itinit_private.trips' or name='trip_id' loop
    execute format($sql$update %s t set %I=n.new_id from new_ids n where n.trip_id='' and n.id=t.%2$I$sql$,
      c.owner,c.name);
  end loop;
  update itinit_private.feedback f set trip_id=null
    where trip_id is not null and not exists(select from itinit_private.trips t where t.id=f.trip_id);

  for c in select owner,string_agg(format('alter column %I type uuid using %1$I::uuid',name),',') changes
    from id_columns group by owner loop
    execute format('alter table %s %s',c.owner,c.changes);
  end loop;
  foreach link in array links loop execute link; end loop;
  drop view id_columns;
end $$;
drop domain itinit_private.key;

create unique index visit_options_chosen on itinit_private.visit_options(trip_id,visit_id) where chosen;
create unique index stay_options_chosen on itinit_private.stay_options(trip_id,stay_id) where chosen;
create index visit_options_activity on itinit_private.visit_options(trip_id,activity_id);
create index visit_bookings_option on itinit_private.visit_bookings(trip_id,visit_id,activity_id);
create index visit_exceptions_traveler on itinit_private.visit_exceptions(trip_id,traveler_id);
create index visits_parent on itinit_private.visits(trip_id,parent_id);
create index visits_path on itinit_private.visits(trip_id,path_id);
create index day_ideas_activity on itinit_private.day_ideas(trip_id,activity_id);
create index day_ideas_parent on itinit_private.day_ideas(trip_id,parent_id);
create index idea_travelers_traveler on itinit_private.idea_travelers(trip_id,traveler_id);
create index stay_options_activity on itinit_private.stay_options(trip_id,activity_id);
create index stay_guests_traveler on itinit_private.stay_guests(trip_id,traveler_id);
create index transport_legs_transport on itinit_private.transport_legs(trip_id,transport_id);
create index transport_legs_mode on itinit_private.transport_legs(trip_id,mode_id);
create index leg_passengers_traveler on itinit_private.leg_passengers(trip_id,traveler_id);
create index path_travelers_path on itinit_private.path_travelers(trip_id,separate_plans_id,path_id);
create index path_travelers_traveler on itinit_private.path_travelers(trip_id,traveler_id);
create index night_overrides_traveler on itinit_private.night_overrides(trip_id,traveler_id);

-- In which revision something last changed. What belongs to the trip itself has no record.
create table itinit_private.changes(
  trip_id uuid not null references itinit_private.trips(id) on delete cascade,
  kind text not null,
  record_id uuid,
  revision integer not null,
  unique nulls not distinct (trip_id,kind,record_id),
  check ((record_id is null)=(kind in ('title','destination','dates')))
);
create index changes_revision on itinit_private.changes(trip_id,revision);
alter table itinit_private.changes enable row level security;
revoke all on itinit_private.changes from public,anon,authenticated;

alter function itinit_private.is_zone(text) stable;

create type itinit_private.period as (
  starts_at itinit_private.moment,
  start_zone itinit_private.zone,
  ends_at itinit_private.moment,
  end_zone itinit_private.zone,
  display_day itinit_private.day
);

create function itinit_private.trip_format() returns integer
language sql immutable set search_path='' as $$ select 7 $$;

create function itinit_private.record_kinds() returns text[]
language sql immutable set search_path='' as $$
  select array['travelers','activities','modes','separatePlans','visits','dayIdeas','stays','transport','nightOverrides']
$$;

create function itinit_private.period(value jsonb) returns itinit_private.period
language sql immutable set search_path='' as $$
  select (value#>>'{start,instant}')::timestamptz,value#>>'{start,zone}',
    (value#>>'{end,instant}')::timestamptz,value#>>'{end,zone}',(value->>'displayDay')::date
$$;

create function itinit_private.ids(records jsonb) returns uuid[]
language sql immutable set search_path='' as $$
  select array(select (r->>'id')::uuid from itinit_private.list(records) r)
$$;

-- Nobody named means everyone.
create function itinit_private.includes(person uuid, named uuid[]) returns boolean
language sql immutable set search_path='' as $$ select named='{}' or coalesce(person=any(named),false) $$;

-- Who may do what, and whom to tell.

create function itinit_private.trips_of(who uuid) returns setof uuid
language sql stable set search_path='' as $$
  select id from itinit_private.trips where owner_id=who
  union select trip_id from itinit_private.editors where account_id=who
$$;

create function itinit_private.members(p_id uuid) returns setof uuid
language sql stable set search_path='' as $$
  select owner_id from itinit_private.trips where id=p_id
  union select account_id from itinit_private.editors where trip_id=p_id
$$;

create function itinit_private.require_owner(p_id uuid) returns void
language plpgsql set search_path='' as $$
begin
  perform from itinit_private.trips where id=p_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Trip owner access required' using errcode='42501'; end if;
end $$;

create function itinit_private.lock_trip(p_id uuid) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips;
begin
  select * into t from itinit_private.trips where id=p_id for update;
  if (auth.uid() in (select itinit_private.members(p_id))) is not true then
    raise exception 'Trip edit access required' using errcode='42501'; end if;
  return t;
end $$;

create function itinit_private.signal(who uuid, event text, p_id uuid, p_revision integer) returns void
language sql set search_path='' as $$
  select realtime.send(jsonb_build_object('trip',p_id,'revision',p_revision),event,'itinit:' || who,true)
$$;

-- Reading. Each kind has one function, for every record or only the ones named.

create function itinit_private.read_travelers(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',key,'revision',revision,'name',name)
      order by position),'[]')
  from itinit_private.travelers where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create function itinit_private.read_activities(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'name',name,'kind',kind,'subcategory',subcategory,'region',region,'subRegion',sub_region,
      'address',address,'website',website,'notes',notes,'suggestedDuration',suggested_duration,
      'policyIn',to_char(policy_in,'HH24:MI'),'policyOut',to_char(policy_out,'HH24:MI'),
      'nightlyPrice',case when nightly_amount is not null then jsonb_build_object(
        'amount',nightly_amount,'currency',nightly_currency,'fees',nightly_fees) end,
      'cancellationPolicy',cancellation_policy,'itineraryOnly',nullif(itinerary_only,false))) order by id),'[]')
  from itinit_private.activities where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create function itinit_private.read_modes(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'name',name,'type',type,'notes',notes,'website',website)) order by id),'[]')
  from itinit_private.transport_modes where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create function itinit_private.read_separate_plans(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'tripId',key,'revision',s.revision,'title',s.title,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'paths',(select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'travelerIds',(
          select jsonb_agg(m.traveler_id order by m.position) from itinit_private.path_travelers m
            where m.trip_id=key and m.separate_plans_id=s.id and m.path_id=p.id)) order by p.position)
        from itinit_private.paths p where p.trip_id=key and p.separate_plans_id=s.id)) order by s.position),'[]')
  from itinit_private.separate_plans s where s.trip_id=key and (only_ids is null or s.id=any(only_ids))
$$;

create function itinit_private.read_visits(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'tripId',key,'revision',v.revision,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'notes',notes,'holds',nullif(holds,false),'parentId',parent_id,'pathId',path_id,
      'attendance',case when crossing or people.include is not null then jsonb_build_object(
        'include',coalesce(people.include,'[]'),'exclude',coalesce(people.exclude,'[]'),
        'crossing',nullif(crossing,false)) end))
    || jsonb_build_object('plan',case when label is null
        then jsonb_build_object('kind','activity','activityId',options.chosen)
        else jsonb_build_object('kind','choice','label',label,'primaryActivityId',options.chosen,
          'candidateActivityIds',options.every) end,
      'bookings',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('activityId',b.activity_id,
            'reference',b.reference,'zoneChosen',nullif(b.zone_chosen,false),'ticketTime',
            itinit_private.time_range(b.ticket_starts_at,b.ticket_start_zone,b.ticket_ends_at,b.ticket_end_zone,
              b.ticket_display_day))) order by b.position),'[]')
          from itinit_private.visit_bookings b where b.trip_id=key and b.visit_id=v.id))
    order by v.id),'[]')
  from itinit_private.visits v cross join lateral (
    select jsonb_agg(o.activity_id order by o.position) every,
      (jsonb_agg(o.activity_id) filter (where o.chosen))->0 chosen
    from itinit_private.visit_options o where o.trip_id=key and o.visit_id=v.id) options
  cross join lateral (
    select coalesce(jsonb_agg(traveler_id order by position) filter (where attends),
        case when count(*)>0 then '[]'::jsonb end) include,
      jsonb_agg(traveler_id order by position) filter (where not attends) exclude
    from itinit_private.visit_exceptions e where e.trip_id=key and e.visit_id=v.id) people
  where v.trip_id=key and (only_ids is null or v.id=any(only_ids))
$$;

create function itinit_private.read_day_ideas(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'activityId',activity_id,'order',sort,'notes',notes,
      'placement',case when day is not null then jsonb_build_object('kind','day','date',day,'zone',zone,
          'travelerIds',(select jsonb_agg(p.traveler_id order by p.position)
            from itinit_private.idea_travelers p where p.trip_id=key and p.idea_id=i.id))
        else jsonb_build_object('kind','parent','parentId',parent_id) end)) order by id),'[]')
  from itinit_private.day_ideas i where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create function itinit_private.read_stays(key uuid, only_ids uuid[]) returns jsonb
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
    || jsonb_build_object('primaryActivityId',(select activity_id from itinit_private.stay_options o
      where o.trip_id=key and o.stay_id=s.id and o.chosen)) order by s.id),'[]')
  from itinit_private.stays s where s.trip_id=key and (only_ids is null or s.id=any(only_ids))
$$;

create function itinit_private.read_transport(key uuid, only_ids uuid[]) returns jsonb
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
        from itinit_private.transport_legs l where l.trip_id=key and l.transport_id=j.id)) order by j.position),'[]')
  from itinit_private.transport j where j.trip_id=key and (only_ids is null or j.id=any(only_ids))
$$;

create function itinit_private.read_night_overrides(key uuid, only_ids uuid[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',key,'revision',revision,
      'day',day,'travelerId',traveler_id,'status',status,'reason',reason)) order by id),'[]')
  from itinit_private.night_overrides where trip_id=key and (only_ids is null or id=any(only_ids))
$$;

create function itinit_private.read_records(key uuid, kind text, only_ids uuid[] default null) returns jsonb
language sql stable set search_path='' as $$
  select case kind
    when 'travelers' then itinit_private.read_travelers(key,only_ids)
    when 'activities' then itinit_private.read_activities(key,only_ids)
    when 'modes' then itinit_private.read_modes(key,only_ids)
    when 'separatePlans' then itinit_private.read_separate_plans(key,only_ids)
    when 'visits' then itinit_private.read_visits(key,only_ids)
    when 'dayIdeas' then itinit_private.read_day_ideas(key,only_ids)
    when 'stays' then itinit_private.read_stays(key,only_ids)
    when 'transport' then itinit_private.read_transport(key,only_ids)
    when 'nightOverrides' then itinit_private.read_night_overrides(key,only_ids)
  end
$$;

create function itinit_private.details(t itinit_private.trips) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('title',t.title,'destination',t.destination,'startDate',t.start_date,
    'endDate',t.end_date,'timeZone',t.time_zone)
$$;

create function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('schemaVersion',itinit_private.trip_format(),'id',t.id) || itinit_private.details(t)
    || jsonb_object_agg(kind,itinit_private.read_records(t.id,kind))
  from unnest(itinit_private.record_kinds()) kind
$$;

create function itinit_private.clock_traveler(t itinit_private.trips) returns uuid
language sql stable set search_path='' as $$
  select coalesce(
    (select traveler_id from itinit_private.traveler_links where trip_id=t.id and account_id=t.owner_id),
    (select id from itinit_private.travelers where trip_id=t.id order by position limit 1))
$$;

create function itinit_private.membership(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with links as (
    select l.*,itinit_private.person(l.account_id) person from itinit_private.traveler_links l where trip_id=t.id
  ), mine as (
    select * from links where account_id=auth.uid()
  )
  select jsonb_build_object(
    'revision',t.revision,
    'role',case when t.owner_id=auth.uid() then 'owner' else 'editor' end,
    'access',jsonb_build_object(
      'linkedIds',(select coalesce(jsonb_agg(traveler_id order by traveler_id),'[]') from links),
      'selfId',(select traveler_id from mine),
      'prompt',not exists(select from mine)
        and exists(select from itinit_private.editors e
          where e.trip_id=t.id and e.account_id=auth.uid() and not e.decided)
        and (select count(*) from links)<(select count(*) from itinit_private.travelers where trip_id=t.id)),
    'automatic',exists(select from mine where automatic),
    'labels',(select coalesce(jsonb_agg(jsonb_build_object('id',traveler_id,'name',person->>'name',
      'initial',upper(left(person->>'last',1)))),'[]') from links where not custom_name),
    'clockTraveler',itinit_private.clock_traveler(t)
  ) || case when t.owner_id=auth.uid() then jsonb_build_object('members',(
    select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'name',itinit_private.person(u.id)->>'name',
      'travelerId',l.traveler_id) order by u.id<>t.owner_id,u.email)
    from itinit_private.members(t.id) m join auth.users u on u.id=m left join links l on l.account_id=m
  )) else '{}' end
$$;

create function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select itinit_private.membership(t) || jsonb_build_object('trip',itinit_private.document(t))
$$;

-- What changed since a version that the page has, or the whole trip when its changes are no longer known.
create function itinit_private.news(t itinit_private.trips, known integer) returns jsonb
language sql stable set search_path='' as $$
  select case when (known between t.changes_since and t.revision) is not true then itinit_private.workspace(t)
    else itinit_private.membership(t) || jsonb_build_object('id',t.id,'since',known,'change',jsonb_build_object(
      'details',itinit_private.details(t),
      'records',(select coalesce(jsonb_object_agg(kind,jsonb_build_object('saved',saved,
          'removed',to_jsonb(array(select unnest(ids) except select unnest(itinit_private.ids(saved)))))),'{}')
        from (select kind,array_agg(record_id) ids from itinit_private.changes
            where trip_id=t.id and revision>known and record_id is not null group by kind) changed,
          lateral itinit_private.read_records(t.id,kind,ids) saved))) end
$$;

-- Writing. Travelers, activities, separate plans and transport stay in place, because others point to them or
-- because they have an order. The rest is written anew together with what belongs to it.

create function itinit_private.write_travelers(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.travelers where trip_id=key and id=any(removed);
  insert into itinit_private.travelers(trip_id,id,revision,name,position)
    select key,r.id,r.revision,r.name,
        r.ordinality+(select coalesce(max(position),0) from itinit_private.travelers where trip_id=key)
      from rows from (jsonb_to_recordset(saved) as (id uuid,revision integer,name text)) with ordinality r
    on conflict (trip_id,id) do update set revision=excluded.revision,name=excluded.name;
$$;

create function itinit_private.write_activities(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.activities where trip_id=key and id=any(removed);
  insert into itinit_private.activities(trip_id,id,revision,name,kind,subcategory,region,sub_region,address,website,
      notes,suggested_duration,policy_in,policy_out,nightly_amount,nightly_currency,nightly_fees,cancellation_policy,
      itinerary_only)
    select key,id,revision,name,kind,subcategory,region,"subRegion",address,website,notes,"suggestedDuration",
        "policyIn","policyOut",("nightlyPrice"->>'amount')::numeric,"nightlyPrice"->>'currency',
        "nightlyPrice"->>'fees',"cancellationPolicy",coalesce("itineraryOnly",false)
      from jsonb_to_recordset(saved) r(id uuid,revision integer,name text,kind text,subcategory text,region text,
        "subRegion" text,address text,website text,notes text,"suggestedDuration" integer,
        "policyIn" itinit_private.clock,"policyOut" itinit_private.clock,"nightlyPrice" jsonb,
        "cancellationPolicy" text,"itineraryOnly" boolean)
    on conflict (trip_id,id) do update set revision=excluded.revision,name=excluded.name,kind=excluded.kind,
      subcategory=excluded.subcategory,region=excluded.region,sub_region=excluded.sub_region,
      address=excluded.address,website=excluded.website,notes=excluded.notes,
      suggested_duration=excluded.suggested_duration,policy_in=excluded.policy_in,policy_out=excluded.policy_out,
      nightly_amount=excluded.nightly_amount,nightly_currency=excluded.nightly_currency,
      nightly_fees=excluded.nightly_fees,cancellation_policy=excluded.cancellation_policy,
      itinerary_only=excluded.itinerary_only;
$$;

create function itinit_private.write_modes(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.transport_modes where trip_id=key and id=any(removed || itinit_private.ids(saved));
  insert into itinit_private.transport_modes(trip_id,id,revision,name,type,notes,website)
    select key,id,revision,name,type,notes,website
      from jsonb_to_recordset(saved) r(id uuid,revision integer,name text,type text,notes text,website text);
$$;

create function itinit_private.write_separate_plans(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.separate_plans where trip_id=key and id=any(removed);
  delete from itinit_private.paths where trip_id=key and separate_plans_id=any(itinit_private.ids(saved));
  insert into itinit_private.separate_plans(trip_id,id,revision,title,starts_at,start_zone,ends_at,end_zone,
      display_day,position)
    select key,r.id,r.revision,r.title,t.*,
        r.ordinality+(select coalesce(max(position),0) from itinit_private.separate_plans where trip_id=key)
      from rows from (jsonb_to_recordset(saved) as (id uuid,revision integer,title text,time jsonb))
        with ordinality r,itinit_private.period(r.time) t
    on conflict (trip_id,id) do update set revision=excluded.revision,title=excluded.title,
      starts_at=excluded.starts_at,start_zone=excluded.start_zone,ends_at=excluded.ends_at,
      end_zone=excluded.end_zone,display_day=excluded.display_day;
  insert into itinit_private.paths(trip_id,id,separate_plans_id,name,position)
    select key,(p->>'id')::uuid,s.id,p->>'name',n
      from jsonb_to_recordset(saved) s(id uuid,paths jsonb),itinit_private.list(s.paths) with ordinality x(p,n);
  insert into itinit_private.path_travelers(trip_id,separate_plans_id,path_id,traveler_id,position)
    select key,s.id,(p->>'id')::uuid,(person#>>'{}')::uuid,n
      from jsonb_to_recordset(saved) s(id uuid,paths jsonb),itinit_private.list(s.paths) p,
        itinit_private.list(p->'travelerIds') with ordinality x(person,n);
$$;

create function itinit_private.write_visits(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.visits where trip_id=key and id=any(removed || itinit_private.ids(saved));
  insert into itinit_private.visits(trip_id,id,revision,starts_at,start_zone,ends_at,end_zone,display_day,label,notes,
      holds,parent_id,path_id,crossing)
    select key,r.id,r.revision,t.*,case plan->>'kind' when 'choice' then coalesce(plan->>'label','') end,notes,
        coalesce(holds,false),"parentId","pathId",coalesce((attendance->>'crossing')::boolean,false)
      from jsonb_to_recordset(saved) r(id uuid,revision integer,time jsonb,plan jsonb,notes text,holds boolean,
        "parentId" uuid,"pathId" uuid,attendance jsonb),itinit_private.period(r.time) t;
  insert into itinit_private.visit_options(trip_id,visit_id,activity_id,position,chosen)
    select key,id,(option#>>'{}')::uuid,n,plan->>'kind'<>'choice' or option is not distinct from plan->'primaryActivityId'
      from jsonb_to_recordset(saved) r(id uuid,plan jsonb),itinit_private.list(case plan->>'kind'
        when 'choice' then plan->'candidateActivityIds' else jsonb_build_array(plan->'activityId') end)
        with ordinality x(option,n);
  insert into itinit_private.visit_bookings(trip_id,visit_id,position,activity_id,reference,zone_chosen,
      ticket_starts_at,ticket_start_zone,ticket_ends_at,ticket_end_zone,ticket_display_day)
    select key,id,n,(b->>'activityId')::uuid,b->>'reference',coalesce((b->>'zoneChosen')::boolean,false),t.*
      from jsonb_to_recordset(saved) r(id uuid,bookings jsonb),
        itinit_private.list(bookings) with ordinality x(b,n),itinit_private.period(b->'ticketTime') t;
  insert into itinit_private.visit_exceptions(trip_id,visit_id,traveler_id,attends,position)
    select key,id,(person#>>'{}')::uuid,attends,n
      from jsonb_to_recordset(saved) r(id uuid,attendance jsonb),
        (values ('include',true),('exclude',false)) lists(name,attends),
        itinit_private.list(attendance->name) with ordinality x(person,n);
$$;

create function itinit_private.write_day_ideas(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.day_ideas where trip_id=key and id=any(removed || itinit_private.ids(saved));
  insert into itinit_private.day_ideas(trip_id,id,revision,activity_id,sort,notes,day,zone,parent_id)
    select key,id,revision,"activityId","order",notes,
        case placement->>'kind' when 'day' then (placement->>'date')::date end,
        case placement->>'kind' when 'day' then placement->>'zone' end,
        case placement->>'kind' when 'parent' then (placement->>'parentId')::uuid end
      from jsonb_to_recordset(saved) r(id uuid,revision integer,"activityId" uuid,"order" integer,notes text,
        placement jsonb);
  insert into itinit_private.idea_travelers(trip_id,idea_id,traveler_id,position)
    select key,id,(person#>>'{}')::uuid,n from jsonb_to_recordset(saved) r(id uuid,placement jsonb),
      itinit_private.list(placement->'travelerIds') with ordinality x(person,n);
$$;

create function itinit_private.write_stays(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.stays where trip_id=key and id=any(removed || itinit_private.ids(saved));
  insert into itinit_private.stays(trip_id,id,revision,check_in,check_out,arrival,departure,notes)
    select key,id,revision,"checkIn","checkOut",arrival,departure,notes
      from jsonb_to_recordset(saved) r(id uuid,revision integer,"checkIn" date,"checkOut" date,
        arrival itinit_private.clock,departure itinit_private.clock,notes text);
  insert into itinit_private.stay_options(trip_id,stay_id,activity_id,position,chosen,deadline,link,notes,quote_amount,
      quote_currency,quote_basis,quote_fees,quote_check_in,quote_check_out)
    select key,id,(o->>'activityId')::uuid,n,o->'activityId' is not distinct from "primaryActivityId",
        (o->>'deadline')::date,o->>'link',o->>'notes',(o#>>'{quote,amount}')::numeric,o#>>'{quote,currency}',
        o#>>'{quote,basis}',o#>>'{quote,fees}',(o#>>'{quote,dates,checkIn}')::date,(o#>>'{quote,dates,checkOut}')::date
      from jsonb_to_recordset(saved) r(id uuid,"primaryActivityId" jsonb,options jsonb),
        itinit_private.list(options) with ordinality x(o,n);
  insert into itinit_private.stay_bookings(trip_id,stay_id,activity_id,position,reference,reserved_check_in,
      reserved_check_out)
    select key,id,(b->>'activityId')::uuid,n,b->>'reference',(b#>>'{reserved,checkIn}')::date,
        (b#>>'{reserved,checkOut}')::date
      from jsonb_to_recordset(saved) r(id uuid,bookings jsonb),itinit_private.list(bookings) with ordinality x(b,n);
  insert into itinit_private.stay_guests(trip_id,stay_id,traveler_id,position)
    select key,id,(person#>>'{}')::uuid,n from jsonb_to_recordset(saved) r(id uuid,"travelerIds" jsonb),
      itinit_private.list("travelerIds") with ordinality x(person,n);
$$;

create function itinit_private.write_transport(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.transport where trip_id=key and id=any(removed);
  delete from itinit_private.transport_legs where trip_id=key and transport_id=any(itinit_private.ids(saved));
  insert into itinit_private.transport(trip_id,id,revision,position)
    select key,r.id,r.revision,
        r.ordinality+(select coalesce(max(position),0) from itinit_private.transport where trip_id=key)
      from rows from (jsonb_to_recordset(saved) as (id uuid,revision integer)) with ordinality r
    on conflict (trip_id,id) do update set revision=excluded.revision;
  insert into itinit_private.transport_legs(trip_id,transport_id,position,id,type,mode_id,route_from,route_to,
      starts_at,start_zone,ends_at,end_zone,display_day,departure_day,departure_zone,arrival_day,arrival_zone,
      zone_assumed,service,seat,duration,notes,booked,reference,ticket_starts_at,ticket_start_zone,ticket_ends_at,
      ticket_end_zone,ticket_display_day,reserved_from,reserved_to)
    select key,r.id,n,l.id,l.type,l."modeId",l.route->>'from',l.route->>'to',t.*,(l.pending->>'date')::date,
        l.pending->>'departureZone',(l.pending->>'arrivalDate')::date,l.pending->>'arrivalZone',
        coalesce(l."zoneAssumed",false),l.service,l.seat,l.duration,l.notes,l.booking is not null,
        l.booking->>'reference',ticket.*,l."reservedRoute"->>'from',l."reservedRoute"->>'to'
      from jsonb_to_recordset(saved) r(id uuid,legs jsonb),itinit_private.list(legs) with ordinality x(leg,n),
        jsonb_to_record(leg) l(id uuid,type text,"modeId" uuid,route jsonb,time jsonb,pending jsonb,
          "zoneAssumed" boolean,service text,seat text,duration integer,notes text,booking jsonb,"reservedRoute" jsonb),
        itinit_private.period(l.time) t,itinit_private.period(l.booking->'ticketTime') ticket;
  insert into itinit_private.leg_passengers(trip_id,leg_id,traveler_id,position)
    select key,(leg->>'id')::uuid,(person#>>'{}')::uuid,n
      from jsonb_to_recordset(saved) r(legs jsonb),itinit_private.list(legs) leg,
        itinit_private.list(leg->'travelerIds') with ordinality x(person,n);
$$;

create function itinit_private.write_night_overrides(key uuid, saved jsonb, removed uuid[]) returns void
language sql set search_path='' as $$
  delete from itinit_private.night_overrides where trip_id=key and id=any(removed || itinit_private.ids(saved));
  insert into itinit_private.night_overrides(trip_id,id,revision,day,traveler_id,status,reason)
    select key,id,revision,day,"travelerId",status,reason
      from jsonb_to_recordset(saved) r(id uuid,revision integer,day date,"travelerId" uuid,status text,reason text);
$$;

-- What the tables can’t refuse, because it would be gone by then.
create function itinit_private.check_records(key uuid, saved jsonb) returns void
language plpgsql set search_path='' as $$
declare r jsonb;
begin
  if jsonb_typeof(saved) is distinct from 'array' then
    raise exception 'Expected record array' using errcode='22023'; end if;
  if exists(select from itinit_private.list(saved) x where x->>'tripId' is distinct from key::text)
    or (select count(*)<>count(distinct x->'id') from itinit_private.list(saved) x) then
    raise exception 'Invalid record identity' using errcode='22023'; end if;
  for r in select * from itinit_private.list(saved) loop
    if jsonb_path_exists(r,'$.** ? (@.travelerIds.size()==0)') then
      raise exception 'Choose at least one traveler' using errcode='22023'; end if;
    if jsonb_typeof(r->'primaryActivityId')='string' and not exists(select from itinit_private.list(r->'options') o
        where o->'activityId'=r->'primaryActivityId')
      or jsonb_typeof(r#>'{plan,primaryActivityId}')='string'
        and (r#>'{plan,candidateActivityIds}' @> (r#>'{plan,primaryActivityId}')) is not true then
      raise exception 'The chosen option is not one of the options' using errcode='22023'; end if;
  end loop;
end $$;

create function itinit_private.write_records(key uuid, records jsonb) returns void
language plpgsql set search_path='' as $$
declare
  kind text;
  saved jsonb;
  removed uuid[];
begin
  set constraints all deferred;
  for kind,saved,removed in select k,coalesce(r->'saved','[]'),
      array(select (x#>>'{}')::uuid from itinit_private.list(r->'removed') x) from jsonb_each(records) e(k,r)
  loop
    perform itinit_private.check_records(key,saved);
    case kind
      when 'travelers' then perform itinit_private.write_travelers(key,saved,removed);
      when 'activities' then perform itinit_private.write_activities(key,saved,removed);
      when 'modes' then perform itinit_private.write_modes(key,saved,removed);
      when 'separatePlans' then perform itinit_private.write_separate_plans(key,saved,removed);
      when 'visits' then perform itinit_private.write_visits(key,saved,removed);
      when 'dayIdeas' then perform itinit_private.write_day_ideas(key,saved,removed);
      when 'stays' then perform itinit_private.write_stays(key,saved,removed);
      when 'transport' then perform itinit_private.write_transport(key,saved,removed);
      when 'nightOverrides' then perform itinit_private.write_night_overrides(key,saved,removed);
      else raise exception 'Invalid change' using errcode='22023';
    end case;
  end loop;
end $$;

-- Checks that compare several records.

create function itinit_private.check_separate_plans(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.separate_plans s where trip_id=t.id
    and (coalesce(display_day,itinit_private.local_day(starts_at,start_zone)) not between t.start_date and t.end_date
      or itinit_private.local_day(ends_at,end_zone)>t.end_date+1
      or (select count(*) from itinit_private.paths p where p.trip_id=t.id and p.separate_plans_id=s.id)<2)) then
    raise exception 'Invalid separate plans' using errcode='22023'; end if;
  if exists(select from itinit_private.separate_plans a join itinit_private.separate_plans b
      on b.trip_id=a.trip_id and a.id<b.id
    where a.trip_id=t.id and a.starts_at<b.ends_at and b.starts_at<a.ends_at) then
    raise exception 'Separate plans overlap' using errcode='22023'; end if;
  if exists(select from itinit_private.paths where trip_id=t.id
      group by separate_plans_id,lower(name) having count(*)>1)
    or exists(select from itinit_private.paths p where trip_id=t.id and not exists(
      select from itinit_private.path_travelers m
        where m.trip_id=t.id and m.separate_plans_id=p.separate_plans_id and m.path_id=p.id)) then
    raise exception 'Invalid path' using errcode='22023'; end if;
  if exists(select from itinit_private.separate_plans s join itinit_private.travelers r on r.trip_id=s.trip_id
    where s.trip_id=t.id and not exists(select from itinit_private.path_travelers m
      where m.trip_id=t.id and m.separate_plans_id=s.id and m.traveler_id=r.id)) then
    raise exception 'Invalid traveler assignment' using errcode='22023'; end if;
end $$;

create function itinit_private.check_visits(t itinit_private.trips) returns void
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
      having count(o.activity_id)=0 or (v.label is null and (count(*)>1 or not bool_or(o.chosen)))) then
    raise exception 'Invalid visit plan' using errcode='22023'; end if;
  if exists(select from (select parent_id from itinit_private.visits where trip_id=t.id
      union select parent_id from itinit_private.day_ideas where trip_id=t.id) inside
    join itinit_private.visits v on v.trip_id=t.id and v.id=inside.parent_id where not v.holds) then
    raise exception 'Invalid parent activity' using errcode='22023'; end if;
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

create function itinit_private.check_day_ideas(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.day_ideas where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
  if exists(select from itinit_private.day_ideas i join itinit_private.idea_travelers p
      on p.trip_id=i.trip_id and p.idea_id=i.id
    where i.trip_id=t.id and i.day is null) then
    raise exception 'Invalid idea travelers' using errcode='22023'; end if;
end $$;

create function itinit_private.check_stays(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.stays s
      left join itinit_private.stay_options o on o.trip_id=s.trip_id and o.stay_id=s.id
      left join itinit_private.activities a on a.trip_id=o.trip_id and a.id=o.activity_id
    where s.trip_id=t.id group by s.trip_id,s.id having not coalesce(bool_and(a.kind='stay'),false)
      or (not bool_or(o.chosen) and count(*)<2)
      or s.check_in<t.start_date or s.check_out>t.end_date+1) then
    raise exception 'Invalid stay or place to stay' using errcode='22023'; end if;
  if exists(select from itinit_private.night_overrides where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid overnight override' using errcode='22023'; end if;
end $$;

create function itinit_private.check_transport(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
declare
  leg itinit_private.transport_legs;
  current_id uuid;
  arrival timestamptz;
begin
  if exists(select from itinit_private.transport j where trip_id=t.id and not exists(
    select from itinit_private.transport_legs l where l.trip_id=t.id and l.transport_id=j.id)) then
    raise exception 'Invalid transport' using errcode='22023'; end if;
  if exists(select from itinit_private.transport_legs l,lateral (select
      coalesce(departure_day,itinit_private.local_day(starts_at,start_zone)) leaves,
      coalesce(arrival_day,itinit_private.local_day(ends_at,end_zone)) arrives) days
    where trip_id=t.id and (leaves<t.start_date
      or leaves>t.end_date+case when arrives<=t.end_date then 1 else 0 end or arrives not between t.start_date
      and t.end_date+case when itinit_private.is_flight(l) then 0 else 1 end)) then
    raise exception 'Transport outside the trip' using errcode='22023'; end if;
  for leg in select * from itinit_private.transport_legs where trip_id=t.id order by transport_id,position loop
    if leg.transport_id is distinct from current_id then arrival:=null; end if;
    current_id:=leg.transport_id;
    if leg.starts_at is null then arrival:=itinit_private.earliest_arrival(leg,arrival);
    elsif leg.starts_at<arrival then
      raise exception 'Connection leaves before arrival' using errcode='22023';
    else arrival:=leg.ends_at;
    end if;
  end loop;
end $$;

-- The app finds a plan by its ID alone, whatever kind it is.
create function itinit_private.check_ids(key uuid) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select id from (
      select id from itinit_private.travelers where trip_id=key
      union all select id from itinit_private.activities where trip_id=key
      union all select id from itinit_private.transport_modes where trip_id=key
      union all select id from itinit_private.separate_plans where trip_id=key
      union all select id from itinit_private.paths where trip_id=key
      union all select id from itinit_private.visits where trip_id=key
      union all select id from itinit_private.day_ideas where trip_id=key
      union all select id from itinit_private.stays where trip_id=key
      union all select id from itinit_private.transport where trip_id=key
      union all select id from itinit_private.transport_legs where trip_id=key
      union all select id from itinit_private.night_overrides where trip_id=key) ids
    group by id having count(*)>1) then
    raise exception 'Invalid record identity' using errcode='22023'; end if;
end $$;

create function itinit_private.check_trip(t itinit_private.trips) returns void
language plpgsql set search_path='' as $$
begin
  set constraints all immediate;
  if t.size_at_most>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;
  perform itinit_private.check_ids(t.id);
  perform itinit_private.check_separate_plans(t);
  perform itinit_private.check_visits(t);
  perform itinit_private.check_day_ideas(t);
  perform itinit_private.check_stays(t);
  perform itinit_private.check_transport(t);
end $$;

-- Noting what changed.

-- Writes the trip’s own row once. A page that is further behind than the notes go back loads the whole trip.
create function itinit_private.raise_revision(key uuid, details jsonb default '{}', added integer default 0)
returns itinit_private.trips language plpgsql set search_path='' as $$
declare
  t itinit_private.trips;
  size integer;
  noted constant integer:=1000;
begin
  select * into strict t from itinit_private.trips where id=key;
  size:=t.size_at_most+added;
  if size>2000000 then
    size:=length(itinit_private.document(t)::text)+length(details::text); end if;
  update itinit_private.trips set revision=t.revision+1,size_at_most=size,
      changes_since=greatest(t.changes_since,t.revision+1-noted),
      title=coalesce(details->>'title',t.title),destination=coalesce(details->>'destination',t.destination),
      start_date=coalesce((details->>'startDate')::date,t.start_date),
      end_date=coalesce((details->>'endDate')::date,t.end_date),
      time_zone=coalesce(details->>'timeZone',t.time_zone)
    where id=key returning * into t;
  delete from itinit_private.changes where trip_id=key and revision<=t.changes_since;
  return t;
end $$;

create function itinit_private.note_changes(t itinit_private.trips, what text, records uuid[]) returns void
language sql set search_path='' as $$
  insert into itinit_private.changes(trip_id,kind,record_id,revision)
    select distinct t.id,what,id,t.revision from unnest(records) id
    on conflict (trip_id,kind,record_id) do update set revision=excluded.revision
$$;

-- What a change touches. The dates and the time zone count as one, because they move the same plans.
create function itinit_private.touched(change jsonb) returns table(kind text, id uuid, data jsonb)
language sql immutable set search_path='' as $$
  select k,(x->>'id')::uuid,x from jsonb_each(change->'records') e(k,r),itinit_private.list(r->'saved') x
  union all select k,(x#>>'{}')::uuid,null from jsonb_each(change->'records') e(k,r),itinit_private.list(r->'removed') x
  union all select distinct case when k in ('title','destination') then k else 'dates' end,null::uuid,null::jsonb
    from jsonb_object_keys(change->'details') k
$$;

create function itinit_private.apply_change(t itinit_private.trips, change jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare changed text;
begin
  if exists(select from jsonb_each(change->'details') e(k,v) where jsonb_typeof(v)<>'string'
    or k not in ('title','destination','startDate','endDate','timeZone')) then
    raise exception 'Invalid change' using errcode='22023'; end if;
  perform itinit_private.write_records(t.id,change->'records');
  t:=itinit_private.raise_revision(t.id,coalesce(change->'details','{}'),length(change::text));
  for changed in select distinct kind from itinit_private.touched(change) loop
    perform itinit_private.note_changes(t,changed,array(select id from itinit_private.touched(change) where kind=changed));
  end loop;
  perform itinit_private.check_trip(t);
  return t;
end $$;

create function itinit_private.require_same_travelers(key uuid, change jsonb) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.touched(change) r
      left join itinit_private.travelers old on old.trip_id=key and old.id=r.id
    where kind='travelers' and (data is null or data->>'name'<>old.name or exists(
      select from itinit_private.removed_travelers d where d.trip_id=key and d.traveler_id=r.id))) then
    raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;
end $$;

create function itinit_private.depends(a_kind text, a_id uuid, b_kind text, b_id uuid) returns boolean
language sql immutable set search_path='' as $$
  select (a_kind=b_kind and (a_id is not distinct from b_id or a_kind in ('modes','transport')))
    or (a_kind='transport' and b_kind='visits')
    or (a_kind in ('travelers','separatePlans','dates')
      and b_kind not in ('activities','modes','title','destination'))
$$;

-- Whether a friend changed something in the meantime that this change depends on.
create function itinit_private.overtaken(key uuid, known integer, change jsonb) returns boolean
language sql stable set search_path='' as $$
  with mine as materialized (
    select * from itinit_private.touched(change)
  ), theirs as materialized (
    select kind,record_id id from itinit_private.changes where trip_id=key and revision>known
  ), mine_placed as (
    select id,coalesce(data->>'parentId',data#>>'{placement,parentId}')::uuid parent_id,
      (data#>>'{time,start,instant}')::timestamptz starts_at,(data#>>'{time,end,instant}')::timestamptz ends_at
    from mine where kind in ('visits','dayIdeas')
  ), their_placed as (
    select v.id,parent_id,starts_at,ends_at from itinit_private.visits v
      join theirs o on o.kind='visits' and o.id=v.id where trip_id=key
    union all select i.id,parent_id,null,null from itinit_private.day_ideas i
      join theirs o on o.kind='dayIdeas' and o.id=i.id where trip_id=key
  )
  select exists(select from mine m,theirs o where itinit_private.depends(m.kind,m.id,o.kind,o.id)
      or itinit_private.depends(o.kind,o.id,m.kind,m.id))
    or exists(select from mine_placed m,their_placed o where m.starts_at<o.ends_at and o.starts_at<m.ends_at)
    or exists(select from mine_placed m join theirs o on o.kind='visits' and o.id=m.parent_id)
    or exists(select from their_placed o join mine m on m.kind='visits' and m.id=o.parent_id)
$$;

-- Travelers and their accounts.

create function itinit_private.add_traveler(key uuid, who uuid, traveler uuid) returns void
language plpgsql set search_path='' as $$
declare
  person jsonb:=itinit_private.person(who);
  taken text[]:=array(select lower(name) from itinit_private.travelers where trip_id=key);
  base text:=itinit_private.trimmed(person->>'name');
  label text;
  suffix integer:=1;
begin
  if lower(base)=any(taken) and person->>'last'<>'' then
    base:=base || ' ' || upper(left(person->>'last',1)) || '.';
  end if;
  label:=base;
  while lower(label)=any(taken) loop
    suffix:=suffix+1;
    label:=base || ' ' || suffix;
  end loop;
  insert into itinit_private.travelers(trip_id,id,revision,name,position)
    select key,traveler,1,label,coalesce(max(position),0)+1 from itinit_private.travelers where trip_id=key;
  insert into itinit_private.path_travelers(trip_id,separate_plans_id,path_id,traveler_id,position)
    select key,p.separate_plans_id,p.id,traveler,1+(select count(*) from itinit_private.path_travelers m
        where m.trip_id=key and m.separate_plans_id=p.separate_plans_id and m.path_id=p.id)
      from itinit_private.paths p where trip_id=key and position=1;
  update itinit_private.separate_plans set revision=revision+1 where trip_id=key;
end $$;

create function itinit_private.has_booking(key uuid, person uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from itinit_private.stays s
      where trip_id=key and exists(select from itinit_private.stay_bookings b where b.trip_id=key and b.stay_id=s.id)
        and itinit_private.includes(person,array(select traveler_id from itinit_private.stay_guests g
          where g.trip_id=key and g.stay_id=s.id)))
    or exists(select from itinit_private.transport_legs l where trip_id=key and booked
      and itinit_private.includes(person,array(select traveler_id from itinit_private.leg_passengers p
        where p.trip_id=key and p.leg_id=l.id)))
    or exists(select from itinit_private.visits v
      where trip_id=key and exists(select from itinit_private.visit_bookings b where b.trip_id=key and b.visit_id=v.id)
        and (path_id is null or coalesce(
          (select attends from itinit_private.visit_exceptions e
            where e.trip_id=key and e.visit_id=v.id and e.traveler_id=person),
          exists(select from itinit_private.path_travelers m
            where m.trip_id=key and m.path_id=v.path_id and m.traveler_id=person))))
$$;

create or replace function itinit_private.unlink_editor() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select from itinit_private.trips where id=old.trip_id and owner_id=old.account_id)
    then return old; end if;
  delete from itinit_private.traveler_links
    where trip_id=old.trip_id and account_id=old.account_id;
  if found and exists(select from itinit_private.trips where id=old.trip_id) then
    perform itinit_private.raise_revision(old.trip_id);
  end if;
  return old;
end $$;

-- What a view link shows. Nobody’s names, notes or bookings are in it.

create function itinit_private.public_activities(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  with shown as (
    select activity_id id from itinit_private.visit_options where trip_id=trip_key and chosen
    union select activity_id from itinit_private.day_ideas where trip_id=trip_key and day is not null
    union select activity_id from itinit_private.stay_options where trip_id=trip_key and chosen
  ), listed as (
    select id,name,kind,address,subcategory,nullif(itinerary_only,false) itinerary_only
      from itinit_private.activities where trip_id=trip_key and id in (select id from shown)
    union all select id,label,'activity',null,null,null from itinit_private.visits v
      where trip_id=trip_key and not exists(select from itinit_private.visit_options o
        where o.trip_id=trip_key and o.visit_id=v.id and o.chosen)
    union all select stay_id,'Comparing · ' || count(*) || ' options','stay',null,null,null
      from itinit_private.stay_options where trip_id=trip_key group by stay_id having not bool_or(chosen)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
    'name',name,'kind',kind,'address',address,'subcategory',subcategory,'itineraryOnly',itinerary_only))
    order by id),'[]') from listed
$$;

create function itinit_private.public_modes(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'name',name,'type',type)) order by id),'[]')
  from itinit_private.transport_modes m where trip_id=trip_key and exists(select from itinit_private.transport_legs l
    where l.trip_id=trip_key and l.mode_id=m.id and l.starts_at is not null)
$$;

create function itinit_private.public_visits(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'plan',jsonb_build_object('kind','activity','activityId',coalesce(activity_id,id)),
      'bookings',jsonb_build_array(),'holds',nullif(holds,false),'parentId',parent_id)) order by id),'[]')
  from itinit_private.visits v left join itinit_private.visit_options o
    on o.trip_id=v.trip_id and o.visit_id=v.id and o.chosen
  where v.trip_id=trip_key
$$;

create function itinit_private.public_day_ideas(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,'activityId',activity_id,
      'order',sort,'placement',jsonb_strip_nulls(jsonb_build_object('kind','day','date',day,'zone',zone)))
    order by id),'[]')
  from itinit_private.day_ideas where trip_id=trip_key and day is not null
$$;

create function itinit_private.public_stays(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'options',jsonb_build_array(jsonb_build_object('activityId',coalesce(activity_id,id))),
      'primaryActivityId',coalesce(activity_id,id),
      'checkIn',check_in,'checkOut',check_out,'bookings',jsonb_build_array()) order by id),'[]')
  from itinit_private.stays s left join itinit_private.stay_options o
    on o.trip_id=s.trip_id and o.stay_id=s.id and o.chosen
  where s.trip_id=trip_key
$$;

create function itinit_private.public_transport(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(transport order by place),'[]') from (
    select j.position place,jsonb_build_object('id',j.id,'tripId',trip_key,'revision',1,'legs',jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object('id',l.id,'type',l.type,'modeId',l.mode_id,
          'route',jsonb_build_object('from',l.route_from,'to',l.route_to),
          'time',itinit_private.time_range(l.starts_at,l.start_zone,l.ends_at,l.end_zone,l.display_day)))
        order by l.position)) transport
    from itinit_private.transport j join itinit_private.transport_legs l on l.trip_id=j.trip_id and l.transport_id=j.id
    where j.trip_id=trip_key and l.starts_at is not null group by j.trip_id,j.id) timed
$$;

create function itinit_private.public_plans(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
    'groups',(select jsonb_agg((select coalesce(jsonb_agg(v.id order by v.id),'[]') from itinit_private.visits v
        join itinit_private.paths host on host.trip_id=v.trip_id and host.id=v.path_id
        where v.trip_id=trip_key and host.separate_plans_id=s.id and exists(select from itinit_private.path_travelers m
          left join itinit_private.visit_exceptions e
            on e.trip_id=trip_key and e.visit_id=v.id and e.traveler_id=m.traveler_id
          where m.trip_id=trip_key and m.separate_plans_id=s.id and m.path_id=p.id
            and coalesce(e.attends,host.id=p.id)))
        order by p.position)
      from itinit_private.paths p where p.trip_id=trip_key and p.separate_plans_id=s.id)) order by position),'[]')
  from itinit_private.separate_plans s where trip_id=trip_key
$$;

create function itinit_private.public_legs(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.id,
      'counts',itinit_private.includes(itinit_private.clock_traveler(t),array(select traveler_id
        from itinit_private.leg_passengers p where p.trip_id=t.id and p.leg_id=l.id)),
      'assumed',zone_assumed,
      'pending',case when departure_day is not null then jsonb_build_object('date',departure_day,
        'arrivalDate',arrival_day,'from',departure_zone,'zone',arrival_zone,
        'flight',coalesce(itinit_private.is_flight(l),false)) end)) order by l.position)
    from itinit_private.transport_legs l where l.trip_id=t.id and l.transport_id=j.id) order by j.position),'[]')
  from itinit_private.transport j where trip_id=t.id
$$;

-- What the app calls.

create or replace function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('schemaVersion',itinit_private.trip_format(),'id',t.id) || itinit_private.details(t)
    || jsonb_build_object(
      'activities',itinit_private.public_activities(t.id),'modes',itinit_private.public_modes(t.id),
      'visits',itinit_private.public_visits(t.id),'dayIdeas',itinit_private.public_day_ideas(t.id),
      'stays',itinit_private.public_stays(t.id),'transport',itinit_private.public_transport(t.id),
      'travelers',jsonb_build_array(),'separatePlans',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
      'plans',itinit_private.public_plans(t.id),'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

create function public.itinit_load_trip(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select itinit_private.workspace(t) from itinit_private.trips t
    where t.id=p_id and auth.uid() in (select itinit_private.members(p_id)));
end $$;

create function public.itinit_load_trips(p_known jsonb default '{}', p_open uuid[] default null,
  p_only uuid[] default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(case
      when known=t.revision then itinit_private.membership(t) || jsonb_build_object('id',t.id)
      when known is null and t.id<>all(p_open) then itinit_private.membership(t) || jsonb_build_object(
        'unopened',true,'trip',jsonb_build_object('id',t.id,'title',t.title,'destination',t.destination,
          'startDate',t.start_date,'endDate',t.end_date))
      else itinit_private.news(t,known) end order by t.created_at,t.id),'[]')
    from itinit_private.trips t,lateral (select (p_known->>t.id::text)::integer known) k
    where t.id in (select itinit_private.trips_of(auth.uid())) and (p_only is null or t.id=any(p_only)));
end $$;

create function public.itinit_create_trip(p_trip jsonb, p_self uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  key uuid:=p_trip->>'id';
  self uuid:=coalesce(p_self,gen_random_uuid());
  t itinit_private.trips;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if key is null then raise exception 'Invalid trip' using errcode='22023'; end if;
  if (p_trip->'schemaVersion'=to_jsonb(itinit_private.trip_format())) is not true then
    raise exception 'ItinIt was updated. Reload the page, then make this change again.'
      using errcode='22023'; end if;
  if (select count(*) from itinit_private.trips where owner_id=who and id<>key)>=100 then
    raise exception 'You already have 100 trips. Delete one to make room.' using errcode='22023'; end if;
  insert into itinit_private.trips(id,owner_id,title,destination,start_date,end_date,time_zone,size_at_most)
    values(key,who,p_trip->>'title',p_trip->>'destination',(p_trip->>'startDate')::date,(p_trip->>'endDate')::date,
      p_trip->>'timeZone',length(p_trip::text)) on conflict do nothing returning * into t;
  if not found then raise exception 'Trip changed' using errcode='40001'; end if;
  perform itinit_private.write_records(key,(select jsonb_object_agg(kind,
    jsonb_build_object('saved',coalesce(p_trip->kind,'null'))) from unnest(itinit_private.record_kinds()) kind));
  if p_self is null then perform itinit_private.add_traveler(key,who,self); end if;
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(key,self,who);
  perform itinit_private.check_trip(t);
  return itinit_private.workspace(t);
end $$;

-- Refused with the news when a friend changed something that this change depends on, so that the page can merge both.
create function public.itinit_save_change(p_id uuid, p_revision integer, p_change jsonb, p_exact boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  newer boolean:=t.revision is distinct from p_revision;
  refused constant jsonb:='{"saved":false}';
begin
  if newer and ((p_revision between t.changes_since and t.revision) is not true or p_exact
    or itinit_private.overtaken(p_id,p_revision,p_change)) then
    return itinit_private.news(t,p_revision) || refused; end if;
  begin
    perform itinit_private.require_same_travelers(p_id,p_change);
    t:=itinit_private.apply_change(t,p_change);
  exception when data_exception or integrity_constraint_violation then
    if newer then return itinit_private.news(t,p_revision) || refused; end if;
    raise;
  end;
  return itinit_private.news(t,p_revision) || '{"saved":true}';
end $$;

create function public.itinit_delete_trip(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.trips where id=p_id;
end $$;

create function public.itinit_leave_trip(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform from itinit_private.trips where id=p_id for update;
  delete from itinit_private.editors where trip_id=p_id and account_id=auth.uid();
  if not found then raise exception 'You are not an editor of this trip' using errcode='42501'; end if;
end $$;

create function public.itinit_remove_editor(p_id uuid, p_account uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.editors where trip_id=p_id and account_id=p_account;
  if found then
    update itinit_private.trips set invite_token=itinit_private.next_token(invite_token,'reset')
      where id=p_id and invite_token is not null;
  end if;
end $$;

create function public.itinit_view_link(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select view_token from itinit_private.trips where id=p_id);
end $$;

create function public.itinit_change_view_link(p_id uuid, p_change text) returns text
language plpgsql security definer set search_path='' as $$
declare token text;
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set view_token=itinit_private.next_token(view_token,p_change)
    where id=p_id returning view_token into token;
  return token;
end $$;

create function public.itinit_invite_link(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select invite_token from itinit_private.trips where id=p_id);
end $$;

create function public.itinit_change_invite_link(p_id uuid, p_change text) returns text
language plpgsql security definer set search_path='' as $$
declare token text;
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set invite_token=itinit_private.next_token(invite_token,p_change)
    where id=p_id returning invite_token into token;
  return token;
end $$;

create function public.itinit_join_trip(p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips;
  added uuid:=gen_random_uuid();
  separate uuid[];
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into t from itinit_private.trips where invite_token=p_token for update;
  if not found then
    raise exception 'This invite link no longer works. Ask for a new one.' using errcode='22023'; end if;
  if who in (select itinit_private.members(t.id)) then return t.id; end if;
  if exists(select from itinit_private.travelers r where trip_id=t.id and not exists(
    select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=r.id)) then
    insert into itinit_private.editors(trip_id,account_id) values(t.id,who);
  else
    insert into itinit_private.editors(trip_id,account_id,decided) values(t.id,who,true);
    perform itinit_private.add_traveler(t.id,who,added);
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,automatic)
      values(t.id,added,who,true);
    separate:=array(select id from itinit_private.separate_plans where trip_id=t.id);
    t:=itinit_private.raise_revision(t.id,added => 1000*(1+cardinality(separate)));
    perform itinit_private.note_changes(t,'travelers',array[added]);
    perform itinit_private.note_changes(t,'separatePlans',separate);
  end if;
  return t.id;
end $$;

create function public.itinit_assign_traveler(p_id uuid, p_revision integer, p_traveler uuid, p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if (t.revision=p_revision and exists(
    select from itinit_private.travelers where trip_id=p_id and id=p_traveler)) is not true then
    raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if (p_account in (select itinit_private.members(p_id))) is not true then
    raise exception 'Choose a current trip member' using errcode='42501'; end if;
  delete from itinit_private.traveler_links where trip_id=p_id
    and (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  return itinit_private.news(itinit_private.raise_revision(p_id),p_revision);
end $$;

-- "create" and "delete" bring the change to the trip, with the traveler and everything that follows from it.
create function public.itinit_change_traveler(p_id uuid, p_revision integer, p_action text, p_traveler uuid,
  p_from uuid default null, p_change jsonb default null, p_confirm_bookings boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine uuid;
  linked uuid;
  people jsonb:=p_change#>'{records,travelers}';
begin
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.news(t,p_revision);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001'; end if;
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links
    where trip_id=p_id and traveler_id=p_traveler;
  if exists(select from itinit_private.travelers where trip_id=p_id and id=p_traveler)
    is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' then
    if (mine is null and itinit_private.ids(people->'saved')=array[p_traveler]
      and people->'removed'='[]') is not true then
      raise exception 'Check the new traveler' using errcode='22023'; end if;
    perform itinit_private.require_same_travelers(p_id,p_change);
    t:=itinit_private.apply_change(t,p_change);
  end if;
  if p_action in ('claim','create','switch') then
    if linked is not null or mine is distinct from p_from
      or (p_action='switch') is distinct from (mine is not null) then
      raise exception 'Traveler link changed' using errcode='40001'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and account_id=who;
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,custom_name)
      select p_id,id,who,p_action='create' and name<>itinit_private.person(who)->>'name'
        from itinit_private.travelers where trip_id=p_id and id=p_traveler;
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
  elsif p_action='unlink' then
    if linked is null then raise exception 'Traveler link changed' using errcode='40001'; end if;
    if who not in (linked,t.owner_id) then
      raise exception 'Only the linked account or trip owner can unlink' using errcode='42501'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='42501'; end if;
    if people is distinct from jsonb_build_object('saved',jsonb_build_array(),
      'removed',jsonb_build_array(p_traveler)) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(p_id,p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
    t:=itinit_private.apply_change(t,p_change);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action not in ('create','delete') then
    t:=itinit_private.raise_revision(p_id);
  end if;
  return itinit_private.news(t,p_revision);
end $$;

create function public.itinit_activity_interests(p_id uuid, p_activities uuid[] default null) returns jsonb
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

create function public.itinit_set_activity_interest(p_id uuid, p_activity_id uuid, p_interested boolean,
  p_alone boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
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

create function public.itinit_send_feedback(p_report uuid, p_message text, p_trip uuid, p_section text, p_version text,
  p_browser text, p_screenshot text default null) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_message is null or p_message !~ '\S' or length(p_message)>5000 then
    raise exception 'Write up to 5,000 characters' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('itinit feedback'));
  if exists(select from itinit_private.feedback where id=p_report and account_id=who) then return; end if;
  if (select count(*) from itinit_private.feedback where account_id=who and sent_at>now()-interval '1 day')>=100 then
    raise exception 'You sent a lot of feedback today. Try again tomorrow.' using errcode='22023'; end if;
  if (select count(*) from itinit_private.feedback where status in ('new','planned'))>=500 then
    raise exception 'Feedback is full right now. Try again in a few days.' using errcode='22023'; end if;
  insert into itinit_private.feedback(id,account_id,message,trip_id,section,app_version,browser,screenshot)
    values(p_report,who,p_message,
      (select t from itinit_private.trips_of(who) t where t=p_trip),
      p_section,p_version,p_browser,p_screenshot);
end $$;

create or replace function public.itinit_delete_account(p_heirs jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t record;
  heir uuid;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  for t in select id,owner_id from itinit_private.trips
    where id in (select itinit_private.trips_of(who)) order by id for update
  loop
    if t.owner_id<>who then
      delete from itinit_private.editors where trip_id=t.id and account_id=who;
    elsif exists(select from itinit_private.editors where trip_id=t.id) then
      select account_id into heir from itinit_private.editors
        where trip_id=t.id and account_id::text=p_heirs->>t.id::text;
      if not found then
        raise exception 'Someone joined or left one of your trips. Choose again who takes it over.'
          using errcode='40001'; end if;
      update itinit_private.trips set owner_id=heir where id=t.id;
      perform itinit_private.raise_revision(t.id);
      delete from itinit_private.editors where trip_id=t.id and account_id=heir;
    end if;
  end loop;
  delete from auth.users where id=who;
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace='itinit_private'::regnamespace loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
  end loop;
  for f in select oid::regprocedure from pg_proc
    where pronamespace='public'::regnamespace and proname like 'itinit\_%' loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to authenticated',f);
  end loop;
end $$;
grant execute on function public.itinit_read_link(text),public.itinit_invitation(text) to anon;

-- Every page loads the trip anew, because its IDs changed.
update itinit_private.trips set revision=revision+1,changes_since=revision+1;
alter table itinit_private.trips alter column changes_since set default 1;
update itinit_private.trips t set size_at_most=length(itinit_private.document(t)::text);
select itinit_private.check_trip(t) from itinit_private.trips t;

commit;
