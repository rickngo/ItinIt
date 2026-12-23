begin;

-- One lasting invite link per trip, beside the view link. Whoever has it can become an
-- editor with the account they sign in with. Only the owner can see or change it.
alter table itinit_private.trips add column invite_token text unique;

create function public.itinit_invite_link(p_id text) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select invite_token from itinit_private.trips where id=p_id);
end $$;

-- 'create' keeps a link that already exists. Only 'reset' replaces it, and 'off' stops it.
create function public.itinit_change_invite_link(p_id text,p_change text) returns text
language plpgsql security definer set search_path='' as $$
declare token text:=public.itinit_invite_link(p_id);
begin
  if p_change is null or p_change not in ('create','reset','off') then
    raise exception 'Unknown change' using errcode='22023'; end if;
  if p_change='off' then token:=null;
  elsif p_change='reset' or token is null then
    token:=replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
  end if;
  update itinit_private.trips set invite_token=token where id=p_id;
  return token;
end $$;

-- What a visitor sees before joining: the title, and the trip's ID if they are already on it.
create function public.itinit_invitation(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('title',t.document->>'title','trip',case when auth.uid() in (
    select itinit_private.members(t.id)) then t.id end)
  from itinit_private.trips t where t.invite_token=p_token
$$;

-- Joining leaves the same waiting invitation as an email address from the owner. The next
-- itinit_load_trips accepts it, so travelers and signals work the same way for both.
create function public.itinit_join_trip(p_token text) returns text
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  address text;
  key text;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  -- The lock waits for a reset or a removal, and then looks at the link again.
  select id into key from itinit_private.trips where invite_token=p_token for update;
  if not found then
    raise exception 'This invite link no longer works. Ask for a new one.' using errcode='22023'; end if;
  if who in (select itinit_private.members(key)) then return key; end if;
  select lower(email) into address from auth.users where id=who and email_confirmed_at is not null;
  if address is null then
    raise exception 'Confirm your email address first' using errcode='22023'; end if;
  insert into itinit_private.editors(trip_id,email) values(key,address) on conflict do nothing;
  return key;
end $$;

revoke all on function public.itinit_invite_link(text),public.itinit_change_invite_link(text,text),
  public.itinit_invitation(text),public.itinit_join_trip(text) from public,anon,authenticated;
grant execute on function public.itinit_invite_link(text),public.itinit_change_invite_link(text,text),
  public.itinit_join_trip(text) to authenticated;
grant execute on function public.itinit_invitation(text) to anon,authenticated;

commit;
