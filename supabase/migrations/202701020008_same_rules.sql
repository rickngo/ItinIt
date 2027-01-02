-- Refuses what the app refuses too: two bookings of one activity in a visit, check-in hours on anything but a place to stay,
-- and a visit or Anytime item at a place to stay. A day needs a time to belong to.
begin;

update itinit_private.activities set policy_in=null,policy_out=null where kind<>'stay';
update itinit_private.visit_bookings set ticket_display_day=null where ticket_starts_at is null;
update itinit_private.transport_legs set display_day=null where starts_at is null;
update itinit_private.transport_legs set ticket_display_day=null where ticket_starts_at is null;

alter table itinit_private.activities
  drop constraint activities_stay_details_check,
  add constraint activities_stay_details_check
    check (kind='stay' or num_nonnulls(policy_in,policy_out,nightly_amount,cancellation_policy)=0);
drop index itinit_private.visit_bookings_option;
alter table itinit_private.visit_bookings
  add unique (trip_id,visit_id,activity_id),
  add check (ticket_starts_at is not null or ticket_display_day is null);
alter table itinit_private.transport_legs
  add check (starts_at is not null or display_day is null),
  add check (ticket_starts_at is not null or ticket_display_day is null);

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
      having count(o.activity_id)=0 or (v.label is null and (count(*)>1 or not bool_or(o.chosen)))) then
    raise exception 'Invalid visit plan' using errcode='22023'; end if;
  if exists(select from itinit_private.visit_options o
      join itinit_private.activities a on a.trip_id=o.trip_id and a.id=o.activity_id
    where o.trip_id=t.id and a.kind='stay') then
    raise exception 'A place to stay needs a stay' using errcode='22023'; end if;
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

create or replace function itinit_private.check_day_ideas(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
begin
  if exists(select from itinit_private.day_ideas where trip_id=t.id
    and day not between t.start_date and t.end_date) then
    raise exception 'Invalid day suggestion' using errcode='22023'; end if;
  if exists(select from itinit_private.day_ideas i
      join itinit_private.activities a on a.trip_id=i.trip_id and a.id=i.activity_id
    where i.trip_id=t.id and a.kind='stay') then
    raise exception 'A place to stay needs a stay' using errcode='22023'; end if;
  if exists(select from itinit_private.day_ideas i join itinit_private.idea_travelers p
      on p.trip_id=i.trip_id and p.idea_id=i.id
    where i.trip_id=t.id and i.day is null) then
    raise exception 'Invalid idea travelers' using errcode='22023'; end if;
end $$;

select itinit_private.check_trip(t) from itinit_private.trips t;

commit;
