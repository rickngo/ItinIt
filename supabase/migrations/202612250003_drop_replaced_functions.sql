begin;

-- Apply this after the app that no longer calls these functions, and saves all transport in
-- journeys, is live.
drop function public.itinit_enable_link(text), public.itinit_reset_link(text), public.itinit_revoke_link(text),
  public.itinit_list_editors(text), public.itinit_remove_editor(text,text);

create function itinit_private.check_transport(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare legs text[]:=array(select l->>'id' from itinit_private.list(doc->'journeys') j,itinit_private.list(j->'legs') l);
begin
  if exists(select from itinit_private.list(doc->'visits') v
    join itinit_private.list(doc->'activities') a on a->>'id'=v#>>'{plan,activityId}'
    where a->>'kind'='transport' and not v->>'id'=any(legs)) then
    raise exception 'Transport outside a journey' using errcode='22023'; end if;
end $$;
revoke all on function itinit_private.check_transport(jsonb) from public,anon,authenticated;

create or replace function itinit_private.check_trip(doc jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform itinit_private.check_records(doc);
  perform itinit_private.check_visits(doc);
  perform itinit_private.check_splits(doc);
  perform itinit_private.check_parents(doc);
  perform itinit_private.check_stays(doc);
  perform itinit_private.check_journeys(doc);
  perform itinit_private.check_transport(doc);
end $$;

do $$
declare t itinit_private.trips;
begin
  for t in select * from itinit_private.trips loop
    perform itinit_private.check_trip(itinit_private.document(t));
  end loop;
end $$;

commit;
