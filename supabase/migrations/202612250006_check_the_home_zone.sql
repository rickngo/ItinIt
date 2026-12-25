begin;

create or replace function itinit_private.check_zones(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_zone(zone) from (
    select doc->>'timeZone' zone
    union select e->>k from itinit_private.list(doc->'visits') v
      cross join lateral (
        select v->'time' r union all select v->'flightTime'
        union all select b->'ticketTime' from itinit_private.list(v->'bookings') b) ranges
      cross join lateral (values (r->'start'),(r->'end')) ends(e)
      cross join (values ('zone'),('localZone')) keys(k)
      where jsonb_typeof(r)='object' and (k='zone' or e ? k)
    union select s#>>array['time',k,'zone'] from itinit_private.list(doc->'splits') s,
      (values ('start'),('end')) ends(k)
    union select l#>>array['pending',k] from itinit_private.list(doc->'journeys') j,
      itinit_private.list(j->'legs') l,(values ('departureZone'),('arrivalZone')) keys(k)
      where l ? 'pending') zones;
end $$;

do $$
declare t itinit_private.trips;
begin
  for t in select * from itinit_private.trips loop
    perform itinit_private.check_trip(itinit_private.document(t));
  end loop;
end $$;

commit;
