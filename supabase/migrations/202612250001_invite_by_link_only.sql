begin;

-- Friends join with the invite link, and only after they choose to. An owner can no longer
-- put a trip on somebody's list by email address. Invitations that are waiting still work.
revoke execute on function public.itinit_invite_editor(text,text) from public,anon,authenticated;

-- Somebody who is removed may still have the invite link, so a working one is replaced in the
-- same step. A link that is off stays off.
create or replace function public.itinit_remove_editor(p_id text,p_email text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.editors where trip_id=p_id and email=lower(trim(p_email));
  if found and public.itinit_invite_link(p_id) is not null then
    perform public.itinit_change_invite_link(p_id,'reset');
  end if;
end $$;

commit;
