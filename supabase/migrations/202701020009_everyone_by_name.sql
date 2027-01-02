-- A stay or Anytime item that names every traveler is for everyone, also for who joins later.
-- Transport that names everyone stays as it is: it would change the clock that the trip's plans are saved on.
begin;

with stays as (
  delete from itinit_private.stay_guests g using (
    select trip_id,stay_id from itinit_private.stay_guests n group by trip_id,stay_id
    having count(*)=(select count(*) from itinit_private.travelers t where t.trip_id=n.trip_id)
  ) everyone where g.trip_id=everyone.trip_id and g.stay_id=everyone.stay_id returning g.trip_id
), ideas as (
  delete from itinit_private.idea_travelers i using (
    select trip_id,idea_id from itinit_private.idea_travelers n group by trip_id,idea_id
    having count(*)=(select count(*) from itinit_private.travelers t where t.trip_id=n.trip_id)
  ) everyone where i.trip_id=everyone.trip_id and i.idea_id=everyone.idea_id returning i.trip_id
)
update itinit_private.trips set revision=revision+1,changes_since=revision+1
where id in (select trip_id from stays union select trip_id from ideas);

commit;
