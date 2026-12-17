begin;

-- Keep the locked membership and revision checks in the private record writer.
-- Extend the split validator for multi-day intervals and visit exceptions.
create or replace function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  previous itinit_private.trips;
  result jsonb;
  travelers jsonb;
  splits jsonb;
  s jsonb;
  p jsonb;
  v jsonb;
  who text;
  visit_id text;
  used_people text[];
  used_visits text[] := '{}';
  record_ids text[];
  path_names text[];
  split_day date;
  seen_exceptions text[];
  begin_at timestamptz;
  end_at timestamptz;
begin
  -- Older clients do not send these fields. Preserve existing assignments when
  -- they edit unrelated activities. The underlying save checks revision and membership.
  if p_revision is not null then
    select * into previous from itinit_private.trips where id=p_trip->>'id' for update;
  end if;
  travelers := coalesce(p_trip->'travelers',previous.document->'travelers','[]'::jsonb);
  splits := coalesce(p_trip->'splits',previous.document->'splits','[]'::jsonb);
  p_trip := p_trip || jsonb_build_object('travelers',travelers,'splits',splits);
  result := itinit_private.itinit_save_trip(p_trip,p_revision);

  if jsonb_typeof(travelers) <> 'array' or jsonb_typeof(splits) <> 'array' then
    raise exception 'Invalid trip groups' using errcode='22023';
  end if;
  select coalesce(array_agg(a.id),'{}') into record_ids
    from itinit_private.agenda_records a where a.trip_id=p_trip->>'id';
  for s in select value from jsonb_array_elements(travelers || splits) loop
    if s->>'tripId' is distinct from p_trip->>'id' or coalesce(s->>'id','')='' or
       coalesce((s->>'revision')::integer,0)<1 or s->>'id'=any(record_ids) then
      raise exception 'Invalid group record' using errcode='22023';
    end if;
    record_ids := array_append(record_ids,s->>'id');
  end loop;
  if exists(select 1 from jsonb_array_elements(travelers) t where coalesce(trim(t->>'name'),'')='') then
    raise exception 'Missing traveler name' using errcode='22023';
  end if;
  for s in select value from jsonb_array_elements(splits) loop
    begin_at := (s#>>'{time,start,instant}')::timestamptz;
    end_at := (s#>>'{time,end,instant}')::timestamptz;
    split_day := coalesce((s#>>'{time,displayDay}')::date,(begin_at at time zone (s#>>'{time,start,zone}'))::date);
    if begin_at is null or end_at is null or end_at<=begin_at or split_day is null or
       split_day not between (p_trip->>'startDate')::date and (p_trip->>'endDate')::date or
       (end_at at time zone (s#>>'{time,end,zone}'))::date > (p_trip->>'endDate')::date + 1 or
       coalesce(trim(s->>'title'),'')='' or jsonb_typeof(s->'paths') is distinct from 'array' or jsonb_array_length(s->'paths')<2 then
      raise exception 'Invalid split window or paths' using errcode='22023';
    end if;
    if exists(select 1 from jsonb_array_elements(splits) other where other->>'id' <> s->>'id' and
       (other#>>'{time,start,instant}')::timestamptz < end_at and begin_at < (other#>>'{time,end,instant}')::timestamptz) then
      raise exception 'Group splits overlap' using errcode='22023';
    end if;
    used_people := '{}';
    path_names := '{}';
    for p in select value from jsonb_array_elements(s->'paths') loop
      if coalesce(p->>'id','')='' or p->>'id'=any(record_ids) or coalesce(trim(p->>'name'),'')='' or
         lower(trim(p->>'name'))=any(path_names) or jsonb_typeof(p->'travelerIds') is distinct from 'array' or
         jsonb_typeof(p->'visitIds') is distinct from 'array' then
        raise exception 'Invalid path' using errcode='22023';
      end if;
      record_ids := array_append(record_ids,p->>'id');
      path_names := array_append(path_names,lower(trim(p->>'name')));
      for who in select jsonb_array_elements_text(p->'travelerIds') loop
        if who=any(used_people) or not exists(select 1 from jsonb_array_elements(travelers) t where t->>'id'=who) then
          raise exception 'Invalid traveler assignment' using errcode='22023';
        end if;
        used_people := array_append(used_people,who);
      end loop;
      for visit_id in select jsonb_array_elements_text(p->'visitIds') loop
        select a.data into v from itinit_private.agenda_records a
          where a.trip_id=p_trip->>'id' and a.collection='visits' and a.id=visit_id;
        if not found or visit_id=any(used_visits) or v->>'regionBlockId' is not null or
          (v#>>'{time,start,instant}')::timestamptz >= end_at or
          (v#>>'{time,end,instant}')::timestamptz <= begin_at or
          (coalesce(v#>>'{attendance,crossing}','false') <> 'true' and (
            (v#>>'{time,start,instant}')::timestamptz < begin_at or
            (v#>>'{time,end,instant}')::timestamptz > end_at)) then
          raise exception 'Invalid path visit or time' using errcode='22023';
        end if;
        if v ? 'attendance' then
          if jsonb_typeof(v#>'{attendance,include}') is distinct from 'array' or
             jsonb_typeof(v#>'{attendance,exclude}') is distinct from 'array' then
            raise exception 'Invalid visit exceptions' using errcode='22023';
          end if;
          seen_exceptions := '{}';
          for who in select jsonb_array_elements_text((v#>'{attendance,include}') || (v#>'{attendance,exclude}')) loop
            if who=any(seen_exceptions) or not exists(select 1 from jsonb_array_elements(travelers) t where t->>'id'=who) then
              raise exception 'Invalid visit attendee' using errcode='22023';
            end if;
            seen_exceptions := array_append(seen_exceptions,who);
          end loop;
          if jsonb_array_length(v#>'{attendance,include}')=0 and not exists(
            select 1 from jsonb_array_elements_text(p->'travelerIds') person
            where not ((v#>'{attendance,exclude}') ? person)
          ) then raise exception 'Empty attendance' using errcode='22023'; end if;
        end if;
        used_visits := array_append(used_visits,visit_id);
      end loop;
    end loop;
  end loop;
  if exists(select 1 from jsonb_array_elements(p_trip->'visits') a
    where a ? 'attendance' and not (a->>'id'=any(used_visits))) then
    raise exception 'Visit attendance outside split' using errcode='22023';
  end if;
  return result;
end $$;
revoke all on function public.itinit_save_trip(jsonb,integer) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer) to authenticated;

-- Anonymous groups are scoped to one interval. Only the occurrence IDs visible
-- to each group cross this boundary. A linked visit still has one public row.
create or replace function public.itinit_read_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  visible jsonb := itinit_private.itinit_read_link(p_token);
  windows jsonb;
begin
  if visible is null or visible->>'schemaVersion' is distinct from '2' then return visible; end if;
  with intervals as (
    select s from itinit_private.trips t,
      lateral jsonb_array_elements(t.document->'splits') s
    where t.id=visible->>'id'
  ), owned as (
    select s->>'id' window_id, p->>'id' host, a.id, a.data->'attendance' exceptions
    from intervals, lateral jsonb_array_elements(s->'paths') p,
      lateral jsonb_array_elements_text(p->'visitIds') visit_id
      join itinit_private.agenda_records a on a.trip_id=visible->>'id'
        and a.collection='visits' and a.id=visit_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'time',jsonb_strip_nulls(jsonb_build_object(
      'start',jsonb_build_object('instant',s#>>'{time,start,instant}','zone',s#>>'{time,start,zone}'),
      'end',jsonb_build_object('instant',s#>>'{time,end,instant}','zone',s#>>'{time,end,zone}'),
      'displayDay',s#>>'{time,displayDay}')),
    'groups',(select jsonb_agg(coalesce((
        select jsonb_agg(o.id order by o.id) from owned o
        where o.window_id=s->>'id' and (
          (o.host=p->>'id' and jsonb_array_length(p->'travelerIds')=0) or
          exists (select 1 from jsonb_array_elements_text(p->'travelerIds') person
            where (o.host=p->>'id' and not coalesce((o.exceptions->'exclude') ? person,false))
              or (o.exceptions->'include') ? person)
        )
      ),'[]'::jsonb) order by sort)
      from jsonb_array_elements(s->'paths') with ordinality paths(p,sort))
  )), '[]'::jsonb) into windows from intervals;
  return visible || jsonb_build_object('plans',windows);
end $$;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;
commit;
