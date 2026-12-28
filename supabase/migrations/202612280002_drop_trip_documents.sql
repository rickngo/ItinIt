begin;

-- Apply this once the app that uses the new tables is live and every trip opens.
alter table itinit_private.trips drop column document;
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

commit;
