begin;

-- Everyone's calendar and the view link show the time where the owner is. An owner who
-- isn't one of the travelers leaves that to the first one.
create function itinit_private.clock_traveler(t itinit_private.trips) returns text
language sql stable set search_path='' as $$
  select coalesce(
    (select l.traveler_id from itinit_private.traveler_links l
      where l.trip_id=t.id and l.account_id=t.owner_id
        and exists(select from jsonb_array_elements(t.document->'travelers') p where p->>'id'=l.traveler_id)),
    t.document#>>'{travelers,0,id}')
$$;

alter function itinit_private.workspace(itinit_private.trips) rename to workspace_labels;
create function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select itinit_private.workspace_labels(t) || jsonb_build_object('clockTraveler',itinit_private.clock_traveler(t))
$$;

-- Says which transport moves that clock, without saying whose it is. Transport without
-- times isn't on the calendar, so it comes with the day and zones that the clock needs.
alter function public.itinit_read_link(text) rename to itinit_read_plans;
alter function public.itinit_read_plans(text) set schema itinit_private;
create function public.itinit_read_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  visible jsonb := itinit_private.itinit_read_plans(p_token);
  legs jsonb;
begin
  if visible is null or visible->>'schemaVersion' is distinct from '2' then return visible; end if;
  select coalesce(jsonb_agg((
    select coalesce(jsonb_agg(jsonb_build_object('id',l->>'id','counts',
        jsonb_typeof(l->'travelerIds') is distinct from 'array'
          or coalesce(l->'travelerIds' ? itinit_private.clock_traveler(t),false)) ||
      case when l->'pending' is null then '{}'::jsonb else jsonb_build_object('pending',jsonb_build_object(
        'arrivalDate',l#>>'{pending,arrivalDate}','from',l#>>'{pending,departureZone}',
        'zone',l#>>'{pending,arrivalZone}','flight',exists(
          select from itinit_private.agenda_records a where a.trip_id=t.id and a.collection='activities'
            and a.id=l#>>'{pending,activityId}' and a.data->>'subcategory'='Flight'))) end
      order by leg),'[]')
    from jsonb_array_elements(j->'legs') with ordinality ls(l,leg)) order by journey),'[]')
  into legs
  from itinit_private.trips t,
    jsonb_array_elements(coalesce(t.document->'journeys','[]')) with ordinality js(j,journey)
  where t.id=visible->>'id';
  return visible || jsonb_build_object('legs',legs);
end $$;

revoke all on function itinit_private.clock_traveler(itinit_private.trips),
  itinit_private.workspace(itinit_private.trips),itinit_private.itinit_read_plans(text)
  from public,anon,authenticated;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;

commit;
