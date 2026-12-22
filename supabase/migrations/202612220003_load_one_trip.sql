-- Saving compares an edit with one trip, so it no longer reads all of them.
-- Unlike itinit_load_trips, this never accepts an invitation: only a trip that is already open can be saved.
create or replace function public.itinit_load_trip(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select itinit_private.workspace(t) from itinit_private.trips t
    where t.id=p_id and (t.owner_id=who or exists(
      select from itinit_private.editors e where e.trip_id=t.id and e.account_id=who)));
end $$;
revoke all on function public.itinit_load_trip(text) from public,anon;
grant execute on function public.itinit_load_trip(text) to authenticated;
