begin;

-- Replaced by the versions that can read or write only some records.
drop function itinit_private.read_visits(text),itinit_private.read_stays(text),
  itinit_private.read_journeys(text),itinit_private.read_splits(text),
  itinit_private.write_rows(text,text,jsonb);

commit;
