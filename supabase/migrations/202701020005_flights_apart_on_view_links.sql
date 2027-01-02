begin;

create function itinit_private.public_visits_in(path itinit_private.paths) returns setof uuid
language sql stable set search_path='' as $$
  select v.id from itinit_private.visits v
    join itinit_private.paths host on host.trip_id=v.trip_id and host.id=v.path_id
  where v.trip_id=path.trip_id and host.separate_plans_id=path.separate_plans_id and exists(
    select from itinit_private.path_travelers m left join itinit_private.visit_exceptions e
      on e.trip_id=path.trip_id and e.visit_id=v.id and e.traveler_id=m.traveler_id
    where m.trip_id=path.trip_id and m.separate_plans_id=path.separate_plans_id and m.path_id=path.id
      and coalesce(e.attends,host.id=path.id))
$$;

create function itinit_private.public_legs_in(path itinit_private.paths) returns setof uuid
language sql stable set search_path='' as $$
  select l.id from itinit_private.separate_plans s join itinit_private.transport_legs l on l.trip_id=s.trip_id
  where s.trip_id=path.trip_id and s.id=path.separate_plans_id and l.starts_at<s.ends_at and l.ends_at>s.starts_at
    and exists(select from itinit_private.leg_passengers p join itinit_private.path_travelers m
        on m.trip_id=p.trip_id and m.traveler_id=p.traveler_id
      where p.trip_id=path.trip_id and p.leg_id=l.id and m.separate_plans_id=s.id and m.path_id=path.id)
$$;

create or replace function itinit_private.public_plans(trip_key uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'time',itinit_private.time_range(starts_at,start_zone,ends_at,end_zone,display_day),
    'groups',(select jsonb_agg((select coalesce(jsonb_agg(plan order by plan),'[]') from (
          select itinit_private.public_visits_in(p) plan union select itinit_private.public_legs_in(p)) plans)
        order by p.position)
      from itinit_private.paths p where p.trip_id=trip_key and p.separate_plans_id=s.id)) order by position),'[]')
  from itinit_private.separate_plans s where trip_id=trip_key
$$;

revoke all on function itinit_private.public_visits_in(itinit_private.paths) from public,anon,authenticated;
revoke all on function itinit_private.public_legs_in(itinit_private.paths) from public,anon,authenticated;

commit;
