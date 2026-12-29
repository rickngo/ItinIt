begin;

-- Anyone with a Google account can sign in, so one account can't fill the database.
create or replace function itinit_private.create_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  who uuid:=auth.uid();
  trip_key text:=doc->>'id';
  self text:='member-' || who;
begin
  perform itinit_private.check_document(doc);
  if (select count(*) from itinit_private.trips where owner_id=who and id<>trip_key)>=100 then
    raise exception 'You already have 100 trips. Delete one to make room.' using errcode='22023'; end if;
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

commit;
