begin;

-- Roster and split rows live in the trip document. They use the same trip lock and
-- per-record revision merge as the saved activities referenced by their paths.
alter function public.itinit_save_trip(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.itinit_save_trip(jsonb,integer) from public, anon, authenticated;

create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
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
       (end_at at time zone (s#>>'{time,end,zone}'))::date >= split_day+2 or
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
          coalesce((v#>>'{time,displayDay}')::date, ((v#>>'{time,start,instant}')::timestamptz at time zone (v#>>'{time,start,zone}'))::date) is distinct from split_day or
          (v#>>'{time,start,instant}')::timestamptz < begin_at or (v#>>'{time,end,instant}')::timestamptz > end_at then
          raise exception 'Invalid path visit or time' using errcode='22023';
        end if;
        used_visits := array_append(used_visits,visit_id);
      end loop;
    end loop;
  end loop;
  return result;
end $$;
revoke all on function public.itinit_save_trip(jsonb,integer) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer) to authenticated;

alter function public.itinit_read_link(text) set schema itinit_private;
revoke all on function itinit_private.itinit_read_link(text) from public,anon,authenticated;
create function public.itinit_read_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  visible jsonb := itinit_private.itinit_read_link(p_token);
  windows jsonb;
begin
  if visible is null or visible->>'schemaVersion' is distinct from '2' then return visible; end if;
  -- Public links show path labels and scheduled stops. Traveler names and
  -- individual assignments are available exclusively in the editing workspace.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',s->>'id','tripId',t.id,'revision',1,'title',s->>'title',
    'time',jsonb_strip_nulls(jsonb_build_object(
      'start',jsonb_build_object('instant',s#>>'{time,start,instant}','zone',s#>>'{time,start,zone}'),
      'end',jsonb_build_object('instant',s#>>'{time,end,instant}','zone',s#>>'{time,end,zone}'),
      'displayDay',s#>>'{time,displayDay}')),
    'paths',(select jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','travelerIds','[]'::jsonb,'visitIds',p->'visitIds') order by sort)
             from jsonb_array_elements(s->'paths') with ordinality paths(p,sort))
  )), '[]'::jsonb) into windows
  from itinit_private.trips t cross join lateral jsonb_array_elements(t.document->'splits') s where t.id=visible->>'id';
  return visible || jsonb_build_object('travelers','[]'::jsonb,'splits',windows);
end $$;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;
commit;
