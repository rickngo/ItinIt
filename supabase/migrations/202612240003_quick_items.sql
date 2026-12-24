-- A view link also says which visits are quick items, so that they look the same there.
begin;

alter function public.itinit_read_link(text) rename to itinit_read_parents;
alter function public.itinit_read_parents(text) set schema itinit_private;
revoke all on function itinit_private.itinit_read_parents(text) from public,anon,authenticated;
create function public.itinit_read_link(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare visible jsonb:=itinit_private.itinit_read_parents(p_token);
begin
  if visible is null or visible->>'schemaVersion' is distinct from '2' then return visible; end if;
  return visible || jsonb_build_object('activities',(
    select coalesce(jsonb_agg(x || case when a.data->'itineraryOnly'='true' then
      '{"itineraryOnly":true}'::jsonb else '{}'::jsonb end order by place),'[]')
    from jsonb_array_elements(visible->'activities') with ordinality xs(x,place)
    left join itinit_private.agenda_records a on a.trip_id=visible->>'id' and a.id=x->>'id'
      and a.collection='activities'));
end $$;
revoke all on function public.itinit_read_link(text) from public;
grant execute on function public.itinit_read_link(text) to anon,authenticated;

commit;
