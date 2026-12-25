begin;

-- Browsers know GMT0, GMT+0 and GMT-0, but no other abbreviation with an offset.
create or replace function itinit_private.check_zone(zone text) returns void
language plpgsql immutable set search_path='' as $$
begin
  if (zone<>'' and zone !~ '^[^/]*[<>,:]'
      and (zone !~ '^[A-Za-z]+[+-]?[0-9]+$' or zone ~* '^GMT[+-]?0$')) is not true then
    raise exception 'Unknown time zone' using errcode='22023'; end if;
  perform timestamptz '2000-01-01 00:00Z' at time zone zone;
end $$;

commit;
