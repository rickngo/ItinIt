begin;

-- Trip format 3, with a table for each kind of record. The app before it can neither open nor save a
-- trip after this, and the app after it can't save one before this, so apply it right before that app
-- goes live.

create temporary table old_trips on commit drop as
  select t.id,itinit_private.document(t) doc from itinit_private.trips t;

-- The same spaces that the app trims.
create function itinit_private.trimmed(value text) returns text
language sql immutable set search_path='' as $$
  select btrim(value,E' \t\n\x0b\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
$$;

-- An unknown name raises an error by itself. Postgres also takes abbreviations with an offset, such
-- as ABC3, of which browsers know only GMT0, GMT+0 and GMT-0.
create function itinit_private.is_zone(zone text) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  if zone='' or zone ~ '^[^/]*[<>,:]' or (zone ~ '^[A-Za-z]+[+-]?[0-9]+$' and zone !~* '^GMT[+-]?0$') then
    return false; end if;
  perform timestamptz '2000-01-01 00:00Z' at time zone zone;
  return true;
end $$;

create domain itinit_private.key as text check (value<>'');
create domain itinit_private.label as text check (value<>'' and value=itinit_private.trimmed(value));
create domain itinit_private.zone as text check (itinit_private.is_zone(value));
create domain itinit_private.day as date check (value between '0001-01-01' and '9999-12-31');
create domain itinit_private.clock as time(0) check (value<'24:00' and extract(second from value)=0);
create domain itinit_private.moment as timestamptz(3) check (value>='0001-01-01Z' and value<'10000-01-01Z');
create domain itinit_private.version as integer check (value>0);

alter table itinit_private.trips
  add column title itinit_private.label,
  add column destination text,
  add column start_date itinit_private.day,
  add column end_date itinit_private.day,
  add column time_zone itinit_private.zone,
  add check (start_date<=end_date);

-- Links between records wait until the whole trip is written. Every key starts with the trip, so
-- that its index finds the rows of one trip. Every table also names the trip itself, so that a
-- deleted trip takes all of its rows at once, before the links between them are checked.

create table itinit_private.travelers (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  position integer not null,
  name itinit_private.label not null,
  primary key (trip_id,id)
);

create table itinit_private.activities (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  name itinit_private.label not null,
  kind text not null check (kind in ('activity','food','hotel')),
  subcategory itinit_private.label,
  region itinit_private.label,
  sub_region itinit_private.label,
  address text,
  website text,
  notes text,
  suggested_duration integer check (suggested_duration between 1 and 1439),
  policy_in itinit_private.clock,
  policy_out itinit_private.clock,
  itinerary_only boolean not null,
  primary key (trip_id,id)
);

create table itinit_private.transport_modes (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  name itinit_private.label not null,
  type itinit_private.label,
  notes text,
  website text,
  primary key (trip_id,id)
);

create table itinit_private.splits (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  position integer not null,
  title itinit_private.label not null,
  starts_at itinit_private.moment not null,
  start_zone itinit_private.zone not null,
  ends_at itinit_private.moment not null,
  end_zone itinit_private.zone not null,
  display_day itinit_private.day,
  primary key (trip_id,id),
  check (starts_at<ends_at)
);

create table itinit_private.split_paths (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  split_id text not null,
  position integer not null,
  name itinit_private.label not null,
  primary key (trip_id,id),
  unique (trip_id,split_id,id),
  foreign key (trip_id,split_id) references itinit_private.splits on delete cascade deferrable
);

-- The key lets each traveler follow only one of the separate plans.
create table itinit_private.path_travelers (
  trip_id text not null references itinit_private.trips on delete cascade,
  split_id text not null,
  traveler_id text not null,
  path_id text not null,
  position integer not null,
  primary key (trip_id,split_id,traveler_id),
  foreign key (trip_id,split_id,path_id) references itinit_private.split_paths(trip_id,split_id,id)
    on delete cascade deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);

-- A label means that the travelers choose between the options. Without one, the only option is chosen.
create table itinit_private.visits (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  label itinit_private.label,
  chosen_id text,
  starts_at itinit_private.moment not null,
  start_zone itinit_private.zone not null,
  ends_at itinit_private.moment not null,
  end_zone itinit_private.zone not null,
  display_day itinit_private.day,
  notes text,
  holds boolean not null,
  parent_id text,
  path_id text,
  crossing boolean not null,
  primary key (trip_id,id),
  foreign key (trip_id,parent_id) references itinit_private.visits deferrable,
  foreign key (trip_id,path_id) references itinit_private.split_paths deferrable,
  check (starts_at<ends_at),
  check (label is not null or chosen_id is not null),
  check (not holds or (label is null and parent_id is null)),
  check (path_id is null or (not holds and parent_id is null)),
  check (path_id is not null or not crossing)
);

create table itinit_private.visit_options (
  trip_id text not null references itinit_private.trips on delete cascade,
  visit_id text not null,
  activity_id text not null,
  position integer not null,
  primary key (trip_id,visit_id,activity_id),
  foreign key (trip_id,visit_id) references itinit_private.visits on delete cascade deferrable,
  foreign key (trip_id,activity_id) references itinit_private.activities deferrable
);
alter table itinit_private.visits add foreign key (trip_id,id,chosen_id)
  references itinit_private.visit_options(trip_id,visit_id,activity_id) deferrable;

create table itinit_private.visit_bookings (
  trip_id text not null references itinit_private.trips on delete cascade,
  visit_id text not null,
  position integer not null,
  activity_id text not null,
  reference text,
  zone_chosen boolean not null,
  ticket_starts_at itinit_private.moment,
  ticket_start_zone itinit_private.zone,
  ticket_ends_at itinit_private.moment,
  ticket_end_zone itinit_private.zone,
  ticket_display_day itinit_private.day,
  primary key (trip_id,visit_id,position),
  foreign key (trip_id,visit_id,activity_id) references itinit_private.visit_options
    on delete cascade deferrable,
  check (num_nulls(ticket_starts_at,ticket_start_zone,ticket_ends_at,ticket_end_zone) in (0,4)),
  check (ticket_starts_at<ticket_ends_at)
);

-- Who joins a visit from another plan, or skips one in their own.
create table itinit_private.visit_exceptions (
  trip_id text not null references itinit_private.trips on delete cascade,
  visit_id text not null,
  traveler_id text not null,
  attends boolean not null,
  position integer not null,
  primary key (trip_id,visit_id,traveler_id),
  foreign key (trip_id,visit_id) references itinit_private.visits on delete cascade deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);

create table itinit_private.day_ideas (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  activity_id text not null,
  sort integer not null,
  day itinit_private.day,
  parent_id text,
  notes text,
  primary key (trip_id,id),
  foreign key (trip_id,activity_id) references itinit_private.activities deferrable,
  foreign key (trip_id,parent_id) references itinit_private.visits deferrable,
  check (num_nonnulls(day,parent_id)=1)
);

create table itinit_private.stays (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  chosen_id text,
  check_in itinit_private.day not null,
  check_out itinit_private.day not null,
  arrival itinit_private.clock,
  departure itinit_private.clock,
  notes text,
  for_everyone boolean not null,
  primary key (trip_id,id),
  check (check_in<check_out)
);

create table itinit_private.stay_options (
  trip_id text not null references itinit_private.trips on delete cascade,
  stay_id text not null,
  activity_id text not null,
  position integer not null,
  deadline itinit_private.day,
  link text check (link ~* '^https?://[^][:space:]/?#@:%<>^|\\[]+(:[0-9]{1,4})?([/?#]|$)'),
  notes text,
  quote_amount numeric check (quote_amount>=0 and quote_amount<1e12),
  quote_currency text check (quote_currency ~ '^[A-Z]{3}$'),
  quote_basis text check (quote_basis in ('nightly','total')),
  quote_fees text check (quote_fees in ('included','extra','unknown')),
  quote_check_in itinit_private.day,
  quote_check_out itinit_private.day,
  primary key (trip_id,stay_id,activity_id),
  foreign key (trip_id,stay_id) references itinit_private.stays on delete cascade deferrable,
  foreign key (trip_id,activity_id) references itinit_private.activities deferrable,
  check (num_nulls(quote_amount,quote_currency,quote_basis,quote_fees,quote_check_in,quote_check_out) in (0,6)),
  check (quote_check_in<quote_check_out)
);
alter table itinit_private.stays add foreign key (trip_id,id,chosen_id)
  references itinit_private.stay_options(trip_id,stay_id,activity_id) deferrable;

create table itinit_private.stay_bookings (
  trip_id text not null references itinit_private.trips on delete cascade,
  stay_id text not null,
  activity_id text not null,
  position integer not null,
  reference text,
  reserved_check_in itinit_private.day,
  reserved_check_out itinit_private.day,
  primary key (trip_id,stay_id,activity_id),
  foreign key (trip_id,stay_id,activity_id) references itinit_private.stay_options
    on delete cascade deferrable,
  check (num_nulls(reserved_check_in,reserved_check_out) in (0,2)),
  check (reserved_check_in<reserved_check_out)
);

create table itinit_private.stay_guests (
  trip_id text not null references itinit_private.trips on delete cascade,
  stay_id text not null,
  traveler_id text not null,
  position integer not null,
  primary key (trip_id,stay_id,traveler_id),
  foreign key (trip_id,stay_id) references itinit_private.stays on delete cascade deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);

create table itinit_private.journeys (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  position integer not null,
  primary key (trip_id,id)
);

-- One ride, with times or with only the days it leaves and arrives.
create table itinit_private.journey_legs (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  journey_id text not null,
  position integer not null,
  type text check (type in ('Train','Flight','Bus','Car','Ferry','Taxi','Walking')),
  mode_id text,
  route_from itinit_private.label not null,
  route_to itinit_private.label not null,
  starts_at itinit_private.moment,
  start_zone itinit_private.zone,
  ends_at itinit_private.moment,
  end_zone itinit_private.zone,
  display_day itinit_private.day,
  departure_day itinit_private.day,
  departure_zone itinit_private.zone,
  arrival_day itinit_private.day,
  arrival_zone itinit_private.zone,
  zone_assumed boolean not null,
  for_everyone boolean not null,
  service text,
  seat text,
  duration integer check (duration>0),
  notes text,
  booked boolean not null,
  reference text,
  ticket_starts_at itinit_private.moment,
  ticket_start_zone itinit_private.zone,
  ticket_ends_at itinit_private.moment,
  ticket_end_zone itinit_private.zone,
  ticket_display_day itinit_private.day,
  reserved_from itinit_private.label,
  reserved_to itinit_private.label,
  primary key (trip_id,id),
  foreign key (trip_id,journey_id) references itinit_private.journeys on delete cascade deferrable,
  foreign key (trip_id,mode_id) references itinit_private.transport_modes deferrable,
  check (num_nonnulls(type,mode_id)=1),
  check (num_nulls(starts_at,start_zone,ends_at,end_zone) in (0,4)),
  check (num_nulls(departure_day,departure_zone,arrival_day,arrival_zone) in (0,4)),
  check (num_nonnulls(starts_at,departure_day)=1),
  check (starts_at<ends_at),
  check (booked or num_nonnulls(reference,ticket_starts_at)=0),
  check (num_nulls(ticket_starts_at,ticket_start_zone,ticket_ends_at,ticket_end_zone) in (0,4)),
  check (ticket_starts_at<ticket_ends_at),
  check (num_nulls(reserved_from,reserved_to) in (0,2))
);

create table itinit_private.leg_passengers (
  trip_id text not null references itinit_private.trips on delete cascade,
  leg_id text not null,
  traveler_id text not null,
  position integer not null,
  primary key (trip_id,leg_id,traveler_id),
  foreign key (trip_id,leg_id) references itinit_private.journey_legs on delete cascade deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);

create table itinit_private.night_overrides (
  trip_id text not null references itinit_private.trips on delete cascade,
  id itinit_private.key,
  revision itinit_private.version not null,
  day itinit_private.day not null,
  traveler_id text,
  status text not null check (status in ('No accommodation needed','Needs accommodation','In transit')),
  reason text,
  primary key (trip_id,id),
  unique nulls not distinct (trip_id,day,traveler_id) deferrable,
  foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable
);

do $$
declare name text;
begin
  foreach name in array array['travelers','activities','transport_modes','splits','split_paths',
    'path_travelers','visits','visit_options','visit_bookings','visit_exceptions','day_ideas','stays',
    'stay_options','stay_bookings','stay_guests','journeys','journey_legs','leg_passengers',
    'night_overrides'] loop
    execute format('alter table itinit_private.%I enable row level security',name);
  end loop;
end $$;

-- Reading a trip

create function itinit_private.moment_text(value timestamptz) returns text
language sql immutable set search_path='' as $$
  select to_char(value at time zone 'UTC',case when extract(microseconds from value)::integer%1000000=0
    then 'YYYY-MM-DD"T"HH24:MI:SS"Z"' else 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"' end)
$$;

create function itinit_private.time_range(starts_at timestamptz,start_zone text,ends_at timestamptz,
  end_zone text,display_day date) returns jsonb
language sql immutable set search_path='' as $$
  select case when starts_at is not null then jsonb_build_object(
      'start',jsonb_build_object('instant',itinit_private.moment_text(starts_at),'zone',start_zone),
      'end',jsonb_build_object('instant',itinit_private.moment_text(ends_at),'zone',end_zone))
    || case when display_day is null then '{}' else jsonb_build_object('displayDay',display_day) end end
$$;

create function itinit_private.read_visits(key text) returns jsonb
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
  where v.trip_id=key
$$;

create function itinit_private.read_stays(key text) returns jsonb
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
  from itinit_private.stays s where s.trip_id=key
$$;

create function itinit_private.read_journeys(key text) returns jsonb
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
  from itinit_private.journeys j where j.trip_id=key
$$;

create function itinit_private.read_splits(key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'tripId',key,'revision',s.revision,'title',s.title,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'paths',(select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'travelerIds',(
          select jsonb_agg(m.traveler_id order by m.position) from itinit_private.path_travelers m
            where m.trip_id=key and m.split_id=s.id and m.path_id=p.id)) order by p.position)
        from itinit_private.split_paths p where p.trip_id=key and p.split_id=s.id)) order by s.position),'[]')
  from itinit_private.splits s where s.trip_id=key
$$;

create or replace function itinit_private.document(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('schemaVersion',3,'id',t.id,'title',t.title,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone,
    'travelers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',revision,
        'name',name) order by position),'[]') from itinit_private.travelers where trip_id=t.id),
    'activities',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'name',name,'kind',kind,'subcategory',subcategory,'region',region,
        'subRegion',sub_region,'address',address,'website',website,'notes',notes,
        'suggestedDuration',suggested_duration,'policyIn',to_char(policy_in,'HH24:MI'),
        'policyOut',to_char(policy_out,'HH24:MI'),'itineraryOnly',nullif(itinerary_only,false))) order by id),'[]')
      from itinit_private.activities where trip_id=t.id),
    'modes',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'name',name,'type',type,'notes',notes,'website',website)) order by id),'[]')
      from itinit_private.transport_modes where trip_id=t.id),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'activityId',activity_id,'order',sort,'notes',notes,
        'placement',case when day is not null then jsonb_build_object('kind','day','date',day)
          else jsonb_build_object('kind','parent','parentId',parent_id) end)) order by id),'[]')
      from itinit_private.day_ideas where trip_id=t.id),
    'nightOverrides',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,
        'revision',revision,'day',day,'travelerId',traveler_id,'status',status,'reason',reason)) order by id),'[]')
      from itinit_private.night_overrides where trip_id=t.id),
    'visits',itinit_private.read_visits(t.id),
    'stays',itinit_private.read_stays(t.id),
    'journeys',itinit_private.read_journeys(t.id),
    'splits',itinit_private.read_splits(t.id))
$$;

-- Writing a trip

create function itinit_private.time_columns(time_range jsonb,prefix text default '') returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object(prefix || 'starts_at',time_range#>'{start,instant}',
    prefix || 'start_zone',time_range#>'{start,zone}',prefix || 'ends_at',time_range#>'{end,instant}',
    prefix || 'end_zone',time_range#>'{end,zone}',prefix || 'display_day',time_range->'displayDay')
$$;

-- Leaves rows that stay the same alone, so that moving one visit writes one row.
create function itinit_private.write_rows(target text,trip_key text,rows jsonb) returns void
language plpgsql set search_path='' as $$
declare
  same_key text;
  keys text;
  changes text;
  written integer;
begin
  select string_agg(format('old.%1$I=new.%1$I',attname),' and ') filter (where in_key),
      string_agg(quote_ident(attname),',') filter (where in_key),
      string_agg(format('%1$I=excluded.%1$I',attname),',') filter (where not in_key)
    into same_key,keys,changes
    from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum>0,
      lateral (select a.attnum=any(i.indkey) in_key) k
    where i.indisprimary and i.indrelid=format('itinit_private.%I',target)::regclass;
  execute format($sql$
    with new as materialized (
      select n.* from itinit_private.list($2) r,
        jsonb_populate_record(null::itinit_private.%1$I,r || jsonb_build_object('trip_id',$1)) n
    ), gone as (
      delete from itinit_private.%1$I old
        where trip_id=$1 and not exists(select from new where %2$s)
    )
    insert into itinit_private.%1$I as old select * from new
      on conflict (%3$s) do update set %4$s where (old.*) is distinct from (excluded.*)
  $sql$,target,same_key,keys,changes) using trip_key,rows;
  execute format('select count(*) from itinit_private.%I where trip_id=$1',target) into written using trip_key;
  if written<>(select count(*) from itinit_private.list(rows)) then
    raise exception 'Duplicate record identity' using errcode='22023'; end if;
end $$;

create function itinit_private.write_trip(doc jsonb) returns void
language plpgsql set search_path='' as $$
declare key text:=doc->>'id';
begin
  set constraints all deferred;
  update itinit_private.trips set title=doc->>'title',destination=doc->>'destination',
    start_date=(doc->>'startDate')::date,end_date=(doc->>'endDate')::date,time_zone=doc->>'timeZone' where id=key;

  perform itinit_private.write_rows('travelers',key,(
    select jsonb_agg(r || jsonb_build_object('position',n))
      from itinit_private.list(doc->'travelers') with ordinality x(r,n)));
  perform itinit_private.write_rows('activities',key,(
    select jsonb_agg(r || jsonb_build_object('sub_region',r->'subRegion','suggested_duration',r->'suggestedDuration',
        'policy_in',r->'policyIn','policy_out',r->'policyOut','itinerary_only',coalesce(r->'itineraryOnly','false')))
      from itinit_private.list(doc->'activities') r));
  perform itinit_private.write_rows('transport_modes',key,doc->'modes');

  perform itinit_private.write_rows('splits',key,(
    select jsonb_agg(r || itinit_private.time_columns(r->'time') || jsonb_build_object('position',n))
      from itinit_private.list(doc->'splits') with ordinality x(r,n)));
  perform itinit_private.write_rows('split_paths',key,(
    select jsonb_agg(p || jsonb_build_object('split_id',s->'id','position',n))
      from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') with ordinality x(p,n)));
  perform itinit_private.write_rows('path_travelers',key,(
    select jsonb_agg(jsonb_build_object('split_id',s->'id','path_id',p->'id','traveler_id',person,'position',n))
      from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p,
        itinit_private.list(p->'travelerIds') with ordinality x(person,n)));

  perform itinit_private.write_rows('visits',key,(
    select jsonb_agg(r || itinit_private.time_columns(r->'time') || jsonb_build_object(
        'label',case r#>>'{plan,kind}' when 'choice' then coalesce(r#>'{plan,label}','""') end,
        'chosen_id',r#>case r#>>'{plan,kind}' when 'choice' then '{plan,primaryActivityId}'
          else '{plan,activityId}' end::text[],
        'holds',coalesce(r->'holds','false'),'parent_id',r->'parentId','path_id',r->'pathId',
        'crossing',coalesce(r#>'{attendance,crossing}','false')))
      from itinit_private.list(doc->'visits') r));
  perform itinit_private.write_rows('visit_options',key,(
    select jsonb_agg(jsonb_build_object('visit_id',r->'id','activity_id',option,'position',n))
      from itinit_private.list(doc->'visits') r,itinit_private.list(case r#>>'{plan,kind}'
        when 'choice' then r#>'{plan,candidateActivityIds}'
        else jsonb_build_array(r#>'{plan,activityId}') end) with ordinality x(option,n)));
  perform itinit_private.write_rows('visit_bookings',key,(
    select jsonb_agg(itinit_private.time_columns(b->'ticketTime','ticket_') || jsonb_build_object(
        'visit_id',r->'id','position',n,'activity_id',b->'activityId','reference',b->'reference',
        'zone_chosen',coalesce(b->'zoneChosen','false')))
      from itinit_private.list(doc->'visits') r,itinit_private.list(r->'bookings') with ordinality x(b,n)));
  perform itinit_private.write_rows('visit_exceptions',key,(
    select jsonb_agg(jsonb_build_object('visit_id',r->'id','traveler_id',person,'attends',attends,'position',n))
      from itinit_private.list(doc->'visits') r,(values ('include',true),('exclude',false)) lists(name,attends),
        itinit_private.list(r->'attendance'->name) with ordinality x(person,n)));
  perform itinit_private.write_rows('day_ideas',key,(
    select jsonb_agg(r || jsonb_build_object('activity_id',r->'activityId','sort',r->'order',
        'day',case r#>>'{placement,kind}' when 'day' then r#>'{placement,date}' end,
        'parent_id',case r#>>'{placement,kind}' when 'parent' then r#>'{placement,parentId}' end))
      from itinit_private.list(doc->'dayIdeas') r));

  perform itinit_private.write_rows('stays',key,(
    select jsonb_agg(r || jsonb_build_object('chosen_id',r->'primaryActivityId','check_in',r->'checkIn',
        'check_out',r->'checkOut','for_everyone',not r ? 'travelerIds'))
      from itinit_private.list(doc->'stays') r));
  perform itinit_private.write_rows('stay_options',key,(
    select jsonb_agg(o || jsonb_build_object('stay_id',r->'id','activity_id',o->'activityId','position',n,
        'quote_amount',o#>'{quote,amount}','quote_currency',o#>'{quote,currency}',
        'quote_basis',o#>'{quote,basis}','quote_fees',o#>'{quote,fees}',
        'quote_check_in',o#>'{quote,dates,checkIn}','quote_check_out',o#>'{quote,dates,checkOut}'))
      from itinit_private.list(doc->'stays') r,itinit_private.list(r->'options') with ordinality x(o,n)));
  perform itinit_private.write_rows('stay_bookings',key,(
    select jsonb_agg(jsonb_build_object('stay_id',r->'id','activity_id',b->'activityId','position',n,
        'reference',b->'reference','reserved_check_in',b#>'{reserved,checkIn}',
        'reserved_check_out',b#>'{reserved,checkOut}'))
      from itinit_private.list(doc->'stays') r,itinit_private.list(r->'bookings') with ordinality x(b,n)));
  perform itinit_private.write_rows('stay_guests',key,(
    select jsonb_agg(jsonb_build_object('stay_id',r->'id','traveler_id',person,'position',n))
      from itinit_private.list(doc->'stays') r,itinit_private.list(r->'travelerIds') with ordinality x(person,n)));

  perform itinit_private.write_rows('journeys',key,(
    select jsonb_agg(r || jsonb_build_object('position',n))
      from itinit_private.list(doc->'journeys') with ordinality x(r,n)));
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
      from itinit_private.list(doc->'journeys') r,itinit_private.list(r->'legs') with ordinality x(l,n)));
  perform itinit_private.write_rows('leg_passengers',key,(
    select jsonb_agg(jsonb_build_object('leg_id',l->'id','traveler_id',person,'position',n))
      from itinit_private.list(doc->'journeys') r,itinit_private.list(r->'legs') l,
        itinit_private.list(l->'travelerIds') with ordinality x(person,n)));
  perform itinit_private.write_rows('night_overrides',key,(
    select jsonb_agg(r || jsonb_build_object('traveler_id',r->'travelerId'))
      from itinit_private.list(doc->'nightOverrides') r));
end $$;

-- The rules that compare several records. The tables check everything else.

create function itinit_private.local_day(value timestamptz,zone text) returns date
language sql immutable set search_path='' as $$ select (value at time zone zone)::date $$;

create function itinit_private.check_document(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','splits','visits','dayIdeas','stays',
    'journeys','nightOverrides'];
begin
  if doc->>'schemaVersion' is distinct from '3' then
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

create function itinit_private.check_ids(key text) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from (
      select id from itinit_private.travelers where trip_id=key
      union all select id from itinit_private.activities where trip_id=key
      union all select id from itinit_private.transport_modes where trip_id=key
      union all select id from itinit_private.splits where trip_id=key
      union all select id from itinit_private.split_paths where trip_id=key
      union all select id from itinit_private.visits where trip_id=key
      union all select id from itinit_private.day_ideas where trip_id=key
      union all select id from itinit_private.stays where trip_id=key
      union all select id from itinit_private.journeys where trip_id=key
      union all select id from itinit_private.journey_legs where trip_id=key
      union all select id from itinit_private.night_overrides where trip_id=key) every
    group by id having count(*)>1) then
    raise exception 'Duplicate record identity' using errcode='22023'; end if;
end $$;

create function itinit_private.check_splits(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.splits s where trip_id=t.id
    and (coalesce(display_day,itinit_private.local_day(starts_at,start_zone)) not between t.start_date and t.end_date
      or itinit_private.local_day(ends_at,end_zone)>t.end_date+1
      or (select count(*) from itinit_private.split_paths p where p.trip_id=t.id and p.split_id=s.id)<2)) then
    raise exception 'Invalid split window or paths' using errcode='22023'; end if;
  if exists(select from itinit_private.splits a join itinit_private.splits b on b.trip_id=a.trip_id and a.id<b.id
    where a.trip_id=t.id and a.starts_at<b.ends_at and b.starts_at<a.ends_at) then
    raise exception 'Group splits overlap' using errcode='22023'; end if;
  if exists(select from itinit_private.split_paths where trip_id=t.id group by split_id,lower(name) having count(*)>1)
    or exists(select from itinit_private.split_paths p where trip_id=t.id and not exists(
      select from itinit_private.path_travelers m where m.trip_id=t.id and m.split_id=p.split_id and m.path_id=p.id)) then
    raise exception 'Invalid path' using errcode='22023'; end if;
  if exists(select from itinit_private.splits s join itinit_private.travelers r on r.trip_id=s.trip_id
    where s.trip_id=t.id and not exists(select from itinit_private.path_travelers m
      where m.trip_id=t.id and m.split_id=s.id and m.traveler_id=r.id)) then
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
      having count(o.activity_id)=0 or (v.label is null and count(*)>1)) then
    raise exception 'Invalid visit plan' using errcode='22023'; end if;
  if exists(select from (select parent_id from itinit_private.visits where trip_id=t.id
      union select parent_id from itinit_private.day_ideas where trip_id=t.id) inside
    join itinit_private.visits v on v.trip_id=t.id and v.id=inside.parent_id where not v.holds) then
    raise exception 'Invalid parent activity' using errcode='22023'; end if;
  if exists(select from itinit_private.day_ideas where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.split_paths p on p.trip_id=v.trip_id and p.id=v.path_id
      join itinit_private.splits s on s.trip_id=v.trip_id and s.id=p.split_id
    where v.trip_id=t.id and not (v.starts_at<s.ends_at and s.starts_at<v.ends_at
      and (v.crossing or (s.starts_at<=v.starts_at and v.ends_at<=s.ends_at)))) then
    raise exception 'Invalid path visit or time' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.visit_exceptions e on e.trip_id=v.trip_id and e.visit_id=v.id
    where v.trip_id=t.id and v.path_id is null) then
    raise exception 'Visit attendance outside split' using errcode='22023'; end if;
  if exists(select from itinit_private.visits v
      join itinit_private.visit_exceptions e on e.trip_id=v.trip_id and e.visit_id=v.id
    where v.trip_id=t.id group by v.id,v.path_id having not bool_or(e.attends) and not exists(
      select from itinit_private.path_travelers m where m.trip_id=t.id and m.path_id=v.path_id
        and m.traveler_id<>all(array_agg(e.traveler_id)))) then
    raise exception 'Empty attendance' using errcode='22023'; end if;
end $$;

create function itinit_private.check_stays(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.stays s
      left join itinit_private.stay_options o on o.trip_id=s.trip_id and o.stay_id=s.id
      left join itinit_private.activities a on a.trip_id=o.trip_id and a.id=o.activity_id
    where s.trip_id=t.id group by s.trip_id,s.id having not coalesce(bool_and(a.kind='hotel'),false)
      or (s.chosen_id is null and count(*)<2)
      or s.check_in<t.start_date or s.check_out>t.end_date+1) then
    raise exception 'Invalid stay or hotel reference' using errcode='22023'; end if;
  if exists(select from itinit_private.stays s where trip_id=t.id and for_everyone=exists(
    select from itinit_private.stay_guests g where g.trip_id=t.id and g.stay_id=s.id)) then
    raise exception 'Invalid stay guests' using errcode='22023'; end if;
  if exists(select from itinit_private.night_overrides where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid overnight override' using errcode='22023'; end if;
end $$;

-- A leg without times has a window: the local days it leaves and arrives, which can last 23 or 25
-- hours. This returns the earliest it can arrive.
create function itinit_private.earliest_arrival(l itinit_private.journey_legs,previous timestamptz)
returns timestamptz language plpgsql immutable set search_path='' as $$
declare
  leaves timestamp:=l.departure_day;
  arrives timestamp:=l.arrival_day;
  departure timestamptz:=greatest(previous,leaves at time zone l.departure_zone);
  arrival timestamptz:=greatest(departure+interval '1 minute',arrives at time zone l.arrival_zone);
begin
  if departure>=(leaves+interval '1 day') at time zone l.departure_zone
    or arrival>=(arrives+interval '1 day') at time zone l.arrival_zone then
    raise exception 'Impossible journey dates' using errcode='22023'; end if;
  return arrival;
end $$;

create function itinit_private.is_flight(l itinit_private.journey_legs) returns boolean
language sql stable set search_path='' as $$
  select 'Flight'=coalesce(l.type,(select type from itinit_private.transport_modes
    where trip_id=l.trip_id and id=l.mode_id))
$$;

create function itinit_private.check_journeys(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
declare
  leg itinit_private.journey_legs;
  journey text;
  arrival timestamptz;
begin
  if exists(select from itinit_private.journeys j where trip_id=t.id and not exists(
    select from itinit_private.journey_legs l where l.trip_id=t.id and l.journey_id=j.id)) then
    raise exception 'Invalid journey' using errcode='22023'; end if;
  if exists(select from itinit_private.journey_legs l where trip_id=t.id and for_everyone=exists(
    select from itinit_private.leg_passengers p where p.trip_id=t.id and p.leg_id=l.id)) then
    raise exception 'Invalid leg passengers' using errcode='22023'; end if;
  if exists(select from itinit_private.journey_legs l,lateral (select
      coalesce(departure_day,itinit_private.local_day(starts_at,start_zone)) leaves,
      coalesce(arrival_day,itinit_private.local_day(ends_at,end_zone)) arrives) days
    where trip_id=t.id and (leaves not between t.start_date and t.end_date or arrives not between t.start_date
      and t.end_date+case when itinit_private.is_flight(l) then 0 else 1 end)) then
    raise exception 'Transport outside the trip' using errcode='22023'; end if;
  for leg in select * from itinit_private.journey_legs where trip_id=t.id order by journey_id,position loop
    if leg.journey_id is distinct from journey then arrival:=null; end if;
    journey:=leg.journey_id;
    if leg.starts_at is null then arrival:=itinit_private.earliest_arrival(leg,arrival);
    elsif leg.starts_at<arrival then
      raise exception 'Connection leaves before arrival' using errcode='22023';
    else arrival:=leg.ends_at;
    end if;
  end loop;
end $$;

create function itinit_private.check_trip(key text) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips;
begin
  set constraints all immediate;
  select * into strict t from itinit_private.trips where id=key;
  perform itinit_private.check_ids(key);
  perform itinit_private.check_splits(t);
  perform itinit_private.check_visits(t);
  perform itinit_private.check_stays(t);
  perform itinit_private.check_journeys(t);
  return t;
end $$;

-- What a member can do

create or replace function itinit_private.clock_traveler(t itinit_private.trips) returns text
language sql stable set search_path='' as $$
  select coalesce(
    (select traveler_id from itinit_private.traveler_links where trip_id=t.id and account_id=t.owner_id),
    (select id from itinit_private.travelers where trip_id=t.id order by position limit 1))
$$;

create function itinit_private.has_booking(key text,person text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from itinit_private.stays s
      where trip_id=key and exists(select from itinit_private.stay_bookings b where b.trip_id=key and b.stay_id=s.id)
        and (for_everyone or exists(select from itinit_private.stay_guests g
          where g.trip_id=key and g.stay_id=s.id and g.traveler_id=person)))
    or exists(select from itinit_private.journey_legs l where trip_id=key and booked
      and (for_everyone or exists(select from itinit_private.leg_passengers p
        where p.trip_id=key and p.leg_id=l.id and p.traveler_id=person)))
    or exists(select from itinit_private.visits v
      where trip_id=key and exists(select from itinit_private.visit_bookings b where b.trip_id=key and b.visit_id=v.id)
        and (path_id is null or coalesce(
          (select attends from itinit_private.visit_exceptions e
            where e.trip_id=key and e.visit_id=v.id and e.traveler_id=person),
          exists(select from itinit_private.path_travelers m
            where m.trip_id=key and m.path_id=v.path_id and m.traveler_id=person))))
$$;

create or replace function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with links as (
    select l.*,itinit_private.person(l.account_id) person from itinit_private.traveler_links l where trip_id=t.id
  ), mine as (
    select * from links where account_id=auth.uid()
  )
  select jsonb_build_object(
    'trip',itinit_private.document(t),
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

-- Joining the roster changes only the first path of each split. Bookings and legs that name people
-- stay as they are.
create function itinit_private.add_traveler(key text,who uuid,traveler text) returns void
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
  insert into itinit_private.path_travelers(trip_id,split_id,path_id,traveler_id,position)
    select key,p.split_id,p.id,traveler,1+(select count(*) from itinit_private.path_travelers m
        where m.trip_id=key and m.split_id=p.split_id and m.path_id=p.id)
      from itinit_private.split_paths p where trip_id=key and position=1;
  update itinit_private.splits set revision=revision+1 where trip_id=key;
end $$;

create or replace function itinit_private.create_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  who uuid:=auth.uid();
  trip_key text:=doc->>'id';
  self text:='member-' || who;
begin
  perform itinit_private.check_document(doc);
  insert into itinit_private.trips(id,owner_id,title,destination,start_date,end_date,time_zone)
    values(trip_key,who,doc->>'title',doc->>'destination',(doc->>'startDate')::date,(doc->>'endDate')::date,
      doc->>'timeZone') on conflict do nothing;
  if not found then raise exception 'Trip changed' using errcode='40001'; end if;
  perform itinit_private.write_trip(doc);
  if not exists(select from itinit_private.travelers where trip_id=trip_key and id=self) then
    perform itinit_private.add_traveler(trip_key,who,self); end if;
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(trip_key,self,who);
  return itinit_private.check_trip(trip_key);
end $$;

-- Only for a trip that the caller has locked.
create or replace function itinit_private.replace_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
begin
  perform itinit_private.check_document(doc);
  perform itinit_private.write_trip(doc);
  update itinit_private.trips set revision=revision+1 where id=doc->>'id';
  return itinit_private.check_trip(doc->>'id');
end $$;

-- A save that isn't from Manage travelers can't delete, rename or bring back a traveler.
create or replace function itinit_private.update_trip(doc jsonb,p_revision integer) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare t itinit_private.trips:=itinit_private.lock_trip(doc->>'id');
begin
  if t.revision<>p_revision then raise exception 'Trip changed' using errcode='40001'; end if;
  if exists(select from itinit_private.travelers old where trip_id=t.id and not exists(
      select from itinit_private.list(doc->'travelers') r where r->>'id'=old.id and r->>'name'=old.name))
    or exists(select from itinit_private.removed_travelers d,itinit_private.list(doc->'travelers') r
      where d.trip_id=t.id and d.traveler_id=r->>'id') then
    raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;
  return itinit_private.replace_trip(doc);
end $$;

create or replace function public.itinit_change_traveler(
  p_id text,p_revision integer,p_action text,p_traveler text,
  p_from text default null,p_trip jsonb default null,p_confirm_bookings boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine text;
  linked uuid;
begin
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.workspace(t);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001'; end if;
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links
    where trip_id=p_id and traveler_id=p_traveler;
  if exists(select from itinit_private.travelers where trip_id=p_id and id=p_traveler)
    is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' and (p_trip->>'id'=p_id and mine is null
    and p_traveler=any(itinit_private.ids(p_trip->'travelers'))
    and jsonb_array_length(p_trip->'travelers')=1+(
      select count(*) from itinit_private.travelers where trip_id=p_id)) is not true then
    raise exception 'Check the new traveler' using errcode='22023'; end if;

  if p_action='create' then t:=itinit_private.update_trip(p_trip,p_revision); end if;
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
    if p_trip->>'id' is distinct from p_id or p_trip->'travelers' is distinct from (
      select coalesce(jsonb_agg(r order by n),'[]')
        from itinit_private.list(itinit_private.document(t)->'travelers') with ordinality people(r,n)
        where r->>'id'<>p_traveler) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(p_id,p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
    t:=itinit_private.replace_trip(p_trip);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action not in ('create','delete') then
    update itinit_private.trips set revision=revision+1 where id=p_id returning * into t;
  end if;
  return itinit_private.workspace(t);
end $$;

create or replace function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid)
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
  update itinit_private.trips set revision=revision+1 where id=p_id returning * into t;
  return itinit_private.workspace(t);
end $$;

-- Somebody who joins picks one of the travelers without an account. With none left, they become a
-- new traveler at once.
create or replace function public.itinit_join_trip(p_token text) returns text
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips;
  added text:=gen_random_uuid();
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
    update itinit_private.trips set revision=revision+1 where id=t.id;
  end if;
  return t.id;
end $$;

create or replace function public.itinit_set_activity_interest(p_id text,p_activity_id text,p_interested boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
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
  return public.itinit_activity_interests(p_id);
end $$;

-- What anyone with a view link can read. Every field is named here, so that a new private one stays
-- private. What isn't decided shows its label or the number of options, and separate plans show
-- groups of visits without names.
create or replace function itinit_private.public_visits(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
      'plan',jsonb_build_object('kind','activity','activityId',coalesce(chosen_id,'public-choice-' || id)),
      'bookings',jsonb_build_array(),'holds',nullif(holds,false),'parentId',parent_id)) order by id),'[]')
  from itinit_private.visits where trip_id=trip_key
$$;

create or replace function itinit_private.public_activities(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  with shown as (
    select chosen_id id from itinit_private.visits where trip_id=trip_key
    union select activity_id from itinit_private.day_ideas where trip_id=trip_key and day is not null
    union select chosen_id from itinit_private.stays where trip_id=trip_key
  ), listed as (
    select id,name,kind,address,subcategory,nullif(itinerary_only,false) itinerary_only
      from itinit_private.activities where trip_id=trip_key and id in (select id from shown)
    union all select 'public-choice-' || id,label,'activity',null,null,null
      from itinit_private.visits where trip_id=trip_key and chosen_id is null
    union all select 'public-stay-' || id,'Comparing · ' || (select count(*) from itinit_private.stay_options o
        where o.trip_id=trip_key and o.stay_id=s.id) || ' options','hotel',null,null,null
      from itinit_private.stays s where trip_id=trip_key and chosen_id is null
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
    'name',name,'kind',kind,'address',address,'subcategory',subcategory,'itineraryOnly',itinerary_only))
    order by id),'[]') from listed
$$;

create function itinit_private.public_stays(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',trip_key,'revision',1,
      'options',jsonb_build_array(jsonb_build_object('activityId',shown)),'primaryActivityId',shown,
      'checkIn',check_in,'checkOut',check_out,'bookings',jsonb_build_array()) order by id),'[]')
  from itinit_private.stays,lateral (select coalesce(chosen_id,'public-stay-' || id) shown) hotel
  where trip_id=trip_key
$$;

-- Only transport with times, which is what the calendar shows.
create function itinit_private.public_journeys(trip_key text) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(journey order by place),'[]') from (
    select j.position place,jsonb_build_object('id',j.id,'tripId',trip_key,'revision',1,'legs',jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object('id',l.id,'type',l.type,'modeId',l.mode_id,
          'route',jsonb_build_object('from',l.route_from,'to',l.route_to),
          'time',itinit_private.time_range(l.starts_at,l.start_zone,l.ends_at,l.end_zone,l.display_day)))
        order by l.position)) journey
    from itinit_private.journeys j join itinit_private.journey_legs l on l.trip_id=j.trip_id and l.journey_id=j.id
    where j.trip_id=trip_key and l.starts_at is not null group by j.trip_id,j.id) timed
$$;

create or replace function itinit_private.public_plans(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
    'groups',(select jsonb_agg((select coalesce(jsonb_agg(v.id order by v.id),'[]') from itinit_private.visits v
        join itinit_private.split_paths host on host.trip_id=v.trip_id and host.id=v.path_id
        where v.trip_id=t.id and host.split_id=s.id and exists(select from itinit_private.path_travelers m
          left join itinit_private.visit_exceptions e
            on e.trip_id=t.id and e.visit_id=v.id and e.traveler_id=m.traveler_id
          where m.trip_id=t.id and m.split_id=s.id and m.path_id=p.id and coalesce(e.attends,host.id=p.id)))
        order by p.position)
      from itinit_private.split_paths p where p.trip_id=t.id and p.split_id=s.id)) order by position),'[]')
  from itinit_private.splits s where trip_id=t.id
$$;

create or replace function itinit_private.public_legs(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',l.id,
      'counts',for_everyone or exists(select from itinit_private.leg_passengers p where p.trip_id=t.id
        and p.leg_id=l.id and p.traveler_id=itinit_private.clock_traveler(t)),
      'assumed',zone_assumed,
      'pending',case when departure_day is not null then jsonb_build_object('date',departure_day,
        'arrivalDate',arrival_day,'from',departure_zone,'zone',arrival_zone,
        'flight',coalesce(itinit_private.is_flight(l),false)) end)) order by l.position)
    from itinit_private.journey_legs l where l.trip_id=t.id and l.journey_id=j.id) order by j.position),'[]')
  from itinit_private.journeys j where trip_id=t.id
$$;

create or replace function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'schemaVersion',3,'id',t.id,'title',t.title,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone,
    'activities',itinit_private.public_activities(t.id),
    'modes',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'name',name,'type',type)) order by id),'[]')
      from itinit_private.transport_modes m where trip_id=t.id and exists(select from itinit_private.journey_legs l
        where l.trip_id=t.id and l.mode_id=m.id and l.starts_at is not null)),
    'visits',itinit_private.public_visits(t.id),
    'dayIdeas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',t.id,'revision',1,
        'activityId',activity_id,'order',sort,'placement',jsonb_build_object('kind','day','date',day)) order by id),'[]')
      from itinit_private.day_ideas where trip_id=t.id and day is not null),
    'stays',itinit_private.public_stays(t.id),
    'journeys',itinit_private.public_journeys(t.id),
    'travelers',jsonb_build_array(),'splits',jsonb_build_array(),'nightOverrides',jsonb_build_array(),
    'plans',itinit_private.public_plans(t),
    'legs',itinit_private.public_legs(t))
  from itinit_private.trips t where t.view_token=p_token
$$;

create or replace function public.itinit_invitation(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('title',t.title,'trip',case when auth.uid() in (
    select itinit_private.members(t.id)) then t.id end)
  from itinit_private.trips t where t.invite_token=p_token
$$;

-- Saved trips. A visit names its separate plan, an activity holds the name of its region, and a
-- journey holds its rides. The original times of a flight are the times on its booking. A way to
-- travel that every trip has isn't saved, and one that a trip saved twice is saved once.
create function pg_temp.third_format(doc jsonb) returns jsonb
language sql stable as $$
  with old_mode as (
    select a->>'id' id,itinit_private.trimmed(a->>'name') name,
      nullif(itinit_private.trimmed(a->>'subcategory'),'') type,
      nullif(a->>'notes','') notes,nullif(a->>'website','') website
    from itinit_private.list(doc->'activities') a where a->>'kind'='transport'
  ), mode as (
    select *,case when notes is null and website is null and lower(name)=lower(case type
          when 'Walking' then 'Walk' else type end)
        and type in ('Train','Flight','Bus','Car','Ferry','Taxi','Walking') then type end usual,
      min(id) over (partition by lower(name),type,notes,website) kept
    from old_mode
  ), path as (
    select p->>'id' id,visit_id from itinit_private.list(doc->'splits') s,itinit_private.list(s->'paths') p,
      jsonb_array_elements_text(p->'visitIds') visit_id
  ), visit as (
    select v->>'id' id,v from itinit_private.list(doc->'visits') v
  ), ride as (
    select l,j->>'id' journey,n,v,
      coalesce(l->'pending',v.v) source,coalesce(l#>'{pending,booking}',v.v#>'{bookings,0}') booking,
      coalesce(l#>>'{pending,activityId}',v.v#>>'{plan,activityId}') old_mode
    from itinit_private.list(doc->'journeys') j,itinit_private.list(j->'legs') with ordinality x(l,n)
      left join visit v on not l ? 'pending' and v.id=l->>'id'
  )
  select doc || jsonb_build_object('schemaVersion',3,
    'activities',(select coalesce(jsonb_agg(jsonb_strip_nulls(a || jsonb_build_object('region',(
        select nullif(itinit_private.trimmed(r->>'name'),'') from itinit_private.list(doc->'regions') r
          where r->>'id'=a->>'regionId')))),'[]')
      from itinit_private.list(doc->'activities') a where a->>'kind'<>'transport'),
    'modes',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tripId',doc->'id','revision',1,'name',name,
        'type',type,'notes',notes,'website',website)),'[]') from mode where usual is null and id=kept),
    'visits',(select coalesce(jsonb_agg(v || case when p.id is null then '{}'
        else jsonb_build_object('pathId',p.id) end),'[]')
      from visit left join path p on p.visit_id=visit.id where not v ? 'route'),
    'stays',(select coalesce(jsonb_agg(s || jsonb_build_object(
        'options',coalesce(s->'options',jsonb_build_array(jsonb_build_object('activityId',s->'activityId'))),
        'primaryActivityId',case when s->>'comparing'='true' then null else s->'activityId' end)),'[]')
      from itinit_private.list(doc->'stays') s),
    'journeys',(select coalesce(jsonb_agg(j || jsonb_build_object('legs',(
        select jsonb_agg((l-'pending') || jsonb_strip_nulls(jsonb_build_object(
            'type',m.usual,'modeId',case when m.usual is null then m.kept end,'route',source->'route',
            'notes',nullif(source->>'notes',''),
            'pending',(l->'pending')-'activityId'-'route'-'notes'-'booking',
            'time',jsonb_set(v->'time','{start,zone}',coalesce(v#>'{time,start,localZone}',
              v#>'{flightTime,start,zone}',v#>'{time,start,zone}')),
            'booking',case when booking is not null
              then jsonb_build_object('ticketTime',v->'flightTime') || booking end)) order by n)
          from ride left join mode m on m.id=old_mode where journey=j->>'id')) order by place),'[]')
      from itinit_private.list(doc->'journeys') with ordinality x(j,place)))
$$;

do $$
declare trip record;
begin
  for trip in select id,pg_temp.third_format(doc) doc from old_trips loop
    perform itinit_private.write_trip(trip.doc);
    perform itinit_private.check_document(trip.doc);
    perform itinit_private.check_trip(trip.id);
  end loop;
end $$;
drop function pg_temp.third_format(jsonb);

alter table itinit_private.trips alter column title set not null,alter column destination set not null,
  alter column start_date set not null,alter column end_date set not null,alter column time_zone set not null,
  drop column document;

-- Hearts were for activities only, and an account is linked to a traveler of the trip.
delete from itinit_private.activity_interests i where not exists(
  select from itinit_private.activities a where a.trip_id=i.trip_id and a.id=i.activity_id);
alter table itinit_private.activity_interests drop constraint activity_interests_trip_id_activity_id_fkey,
  add foreign key (trip_id,activity_id) references itinit_private.activities on delete cascade;
delete from itinit_private.traveler_links l where not exists(
  select from itinit_private.travelers r where r.trip_id=l.trip_id and r.id=l.traveler_id);
alter table itinit_private.traveler_links
  add foreign key (trip_id,traveler_id) references itinit_private.travelers deferrable;

drop table itinit_private.agenda_records;
drop function itinit_private.trip_fields(jsonb),itinit_private.write_records(jsonb),
  itinit_private.add_traveler(jsonb,uuid,text),itinit_private.has_booking(jsonb,text),
  itinit_private.check_trip(jsonb),itinit_private.check_records(jsonb),itinit_private.check_activities(jsonb),
  itinit_private.check_visits(jsonb),itinit_private.check_zones(jsonb),itinit_private.check_zone(text),
  itinit_private.check_visit_days(jsonb),itinit_private.check_splits(jsonb),
  itinit_private.check_attendance(jsonb,jsonb,text[]),itinit_private.check_parents(jsonb),
  itinit_private.check_stays(jsonb),itinit_private.check_journeys(jsonb),itinit_private.check_transport(jsonb),
  itinit_private.names_travelers(jsonb,jsonb),itinit_private.pending_arrival(jsonb,timestamptz),
  itinit_private.local_day(jsonb,text);

revoke all on all functions in schema itinit_private from public,anon,authenticated;

commit;
