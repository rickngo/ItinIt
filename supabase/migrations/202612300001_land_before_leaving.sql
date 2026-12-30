-- Over the date line, a flight home can leave the day after it lands. Only the landing has to be within the trip.
begin;

create or replace function itinit_private.check_transport(t itinit_private.trips) returns void
language plpgsql stable set search_path='' as $$
declare
  leg itinit_private.transport_legs;
  current_id text;
  arrival timestamptz;
begin
  if exists(select from itinit_private.transport j where trip_id=t.id and not exists(
    select from itinit_private.transport_legs l where l.trip_id=t.id and l.transport_id=j.id)) then
    raise exception 'Invalid transport' using errcode='22023'; end if;
  if exists(select from itinit_private.transport_legs l where trip_id=t.id and for_everyone=exists(
    select from itinit_private.leg_passengers p where p.trip_id=t.id and p.leg_id=l.id)) then
    raise exception 'Invalid leg passengers' using errcode='22023'; end if;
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

commit;
