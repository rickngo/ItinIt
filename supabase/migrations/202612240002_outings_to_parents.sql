begin;

-- Apply this after the app that reads parent activities is live. That app reads outings the same
-- way (lib/model/outings.ts), so open pages keep their revisions and nobody has to save first.
insert into itinit_private.agenda_records(trip_id,id,collection,data)
select trip_id,'activity-'||id,'activities',jsonb_build_object('id','activity-'||id,'tripId',trip_id,'revision',1,
  'name',data->'title','kind','activity','subcategory','Sightseeing','regionId',data->'regionId')
from itinit_private.agenda_records where collection='blocks'
on conflict do nothing;

update itinit_private.agenda_records set data=(data-'regionBlockId')
  || jsonb_strip_nulls(jsonb_build_object('parentId',data->'regionBlockId'))
where collection='visits' and data ? 'regionBlockId';

update itinit_private.agenda_records set data=jsonb_set(data,'{placement}',
  jsonb_build_object('kind','parent','parentId',data#>'{placement,blockId}'))
where collection='dayIdeas' and data#>>'{placement,kind}'='region';

update itinit_private.agenda_records set collection='visits',data=jsonb_build_object('id',id,'tripId',trip_id,
  'revision',data->'revision','holds',true,'plan',jsonb_build_object('kind','activity','activityId','activity-'||id),
  'time',data->'time','bookings',jsonb_build_array())
where collection='blocks';

commit;
