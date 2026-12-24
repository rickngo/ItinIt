begin;

-- A parent activity is an ordinary visit that can hold others. What is inside names it with
-- parentId, instead of an outing with regionBlockId. The checks below run on the saved trip,
-- so a wrong reference takes the whole save back.
alter function public.itinit_save_trip(jsonb,integer) rename to save_with_member;
alter function public.save_with_member(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.save_with_member(jsonb,integer) from public,anon,authenticated;
create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  result jsonb:=itinit_private.save_with_member(p_trip,p_revision);
  doc jsonb:=result->'trip';
  parents text[]:=array(select v->>'id' from jsonb_array_elements(doc->'visits') v where v->>'holds'='true');
begin
  if exists(select from jsonb_array_elements(doc->'visits') v where
      (v->>'parentId' is not null and not v->>'parentId'=any(parents))
      or (v->>'holds'='true' and (v->>'parentId' is not null or v#>>'{plan,kind}' is distinct from 'activity'))
      or ((v->>'holds'='true' or v->>'parentId' is not null) and (jsonb_typeof(v->'route')='object'
        or exists(select from jsonb_array_elements(coalesce(doc->'splits','[]')) s,
          jsonb_array_elements(s->'paths') p where (p->'visitIds') ? (v->>'id')))))
    or exists(select from jsonb_array_elements(doc->'dayIdeas') i where i#>>'{placement,kind}'='parent'
      and not coalesce(i#>>'{placement,parentId}'=any(parents),false))
  then raise exception 'Invalid parent activity' using errcode='22023'; end if;
  return result;
end $$;
revoke all on function public.itinit_save_trip(jsonb,integer) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer) to authenticated;

-- The view link shows which visits belong together.
alter function public.itinit_read_link(text) rename to itinit_read_clock;
alter function public.itinit_read_clock(text) set schema itinit_private;
revoke all on function itinit_private.itinit_read_clock(text) from public,anon,authenticated;
create function public.itinit_read_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare visible jsonb:=itinit_private.itinit_read_clock(p_token);
begin
  if visible is null or visible->>'schemaVersion' is distinct from '2' then return visible; end if;
  return visible || jsonb_build_object('visits',(
    select coalesce(jsonb_agg(v || jsonb_strip_nulls(jsonb_build_object(
      'holds',a.data->'holds','parentId',a.data->'parentId')) order by place),'[]')
    from jsonb_array_elements(visible->'visits') with ordinality vs(v,place)
    join itinit_private.agenda_records a on a.trip_id=visible->>'id' and a.id=v->>'id'));
end $$;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;

commit;
