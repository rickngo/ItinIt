-- These use the list of time zones, or turn values into text, so Postgres can't treat their answers as fixed.
begin;
alter function itinit_private.details(itinit_private.trips) stable;
alter function itinit_private.earliest_arrival(itinit_private.transport_legs,timestamptz) stable;
alter function itinit_private.moment_text(timestamptz) stable;
alter function itinit_private.period(jsonb) stable;
alter function itinit_private.time_range(timestamptz,text,timestamptz,text,date) stable;
commit;
