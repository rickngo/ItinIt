begin;

create or replace function itinit_private.public_legs(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg((select jsonb_agg(jsonb_build_object('id',l->>'id',
      'counts',coalesce(not l ? 'travelerIds' or (l->'travelerIds') ? itinit_private.clock_traveler(t),false),
      'assumed',coalesce(l->>'zoneAssumed'='true',false))
      || case when l ? 'pending' then jsonb_build_object('pending',jsonb_build_object(
        'date',l#>'{pending,date}','arrivalDate',l#>'{pending,arrivalDate}','from',l#>'{pending,departureZone}',
        'zone',l#>'{pending,arrivalZone}','flight',exists(select from itinit_private.agenda_records a
          where a.trip_id=t.id and a.id=l#>>'{pending,activityId}' and a.data->>'subcategory'='Flight')))
      else '{}' end order by leg)
    from itinit_private.list(j->'legs') with ordinality ls(l,leg)) order by journey),'[]')
  from itinit_private.list(t.document->'journeys') with ordinality js(j,journey)
$$;

commit;
