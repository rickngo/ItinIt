begin;

-- One lasting view link. The owner can copy it again, so the token is kept beside
-- the hash that anonymous reads look up. Both are only ever written together.
alter table itinit_private.trips add column view_token text;

create function itinit_private.set_link(p_id text,p_token text) returns text
language sql set search_path='' as $$
  update itinit_private.trips set view_token=p_token, view_hash=sha256(convert_to(p_token,'UTF8'))
    where id=p_id returning view_token
$$;

create function public.itinit_view_link(p_id text) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select view_token from itinit_private.trips where id=p_id);
end $$;

create function public.itinit_reset_link(p_id text) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  return itinit_private.set_link(p_id,
    replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''));
end $$;

-- Creating a link that already exists returns it. Only a reset replaces it.
create or replace function public.itinit_enable_link(p_id text) returns text
language sql security definer set search_path='' as $$
  select coalesce(public.itinit_view_link(p_id),public.itinit_reset_link(p_id))
$$;

create or replace function public.itinit_revoke_link(p_id text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  perform itinit_private.set_link(p_id,null);
end $$;

-- Live signals. Each account listens on its own private topic, and the database
-- addresses every signal to the trip's members at that moment. A removed member
-- gets one last signal and nothing after it. Signals carry IDs, never plans.
create policy "Accounts receive their own trip signals" on realtime.messages
  for select to authenticated using (
    extension='broadcast' and (select realtime.topic())='itinit:' || (select auth.uid())
  );

create function itinit_private.members(p_id text) returns setof uuid
language sql stable set search_path='' as $$
  select owner_id from itinit_private.trips where id=p_id
  union select account_id from itinit_private.editors where trip_id=p_id and account_id is not null
$$;

create function itinit_private.signal(who uuid,event text,p_id text,p_revision integer) returns void
language sql set search_path='' as $$
  select realtime.send(jsonb_build_object('trip',p_id,'revision',p_revision),event,'itinit:' || who,true)
$$;

create function itinit_private.signal_trip() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    -- Runs first, while the editors are still known.
    perform itinit_private.signal(m,'trip',old.id,null) from itinit_private.members(old.id) m;
    return old;
  end if;
  perform itinit_private.signal(m,'trip',new.id,new.revision) from itinit_private.members(new.id) m;
  return new;
end $$;
create trigger signal_change after update on itinit_private.trips
  for each row when (old.revision is distinct from new.revision)
  execute function itinit_private.signal_trip();
create trigger signal_delete before delete on itinit_private.trips
  for each row execute function itinit_private.signal_trip();

-- Joining or leaving can leave the plans, and so the revision, untouched.
create function itinit_private.signal_editor() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.account_id is not null and exists(select from itinit_private.trips where id=old.trip_id) then
      perform itinit_private.signal(m,'trip',old.trip_id,null)
        from (select old.account_id m union select * from itinit_private.members(old.trip_id)) people;
    end if;
  elsif new.account_id is distinct from old.account_id then
    perform itinit_private.signal(m,'trip',new.trip_id,null) from itinit_private.members(new.trip_id) m;
  end if;
  return null;
end $$;
create trigger signal_editor after update or delete on itinit_private.editors
  for each row execute function itinit_private.signal_editor();

create function itinit_private.signal_interest() returns trigger
language plpgsql security definer set search_path='' as $$
declare key text:=case when tg_op='DELETE' then old.trip_id else new.trip_id end;
begin
  perform itinit_private.signal(m,'interest',key,null) from itinit_private.members(key) m;
  return null;
end $$;
create trigger signal_interest after insert or delete on itinit_private.activity_interests
  for each row execute function itinit_private.signal_interest();

-- Permanent. Editors, links and every plan go with the trip.
create function public.itinit_delete_trip(p_id text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.trips where id=p_id;
end $$;

-- The same lock and unlinking as removal by the owner. The traveler and plans stay.
create function public.itinit_leave_trip(p_id text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform from itinit_private.trips where id=p_id for update;
  delete from itinit_private.editors where trip_id=p_id and account_id=auth.uid();
  if not found then raise exception 'You are not an editor of this trip' using errcode='42501'; end if;
end $$;

revoke all on function itinit_private.set_link(text,text),itinit_private.members(text),
  itinit_private.signal(uuid,text,text,integer),itinit_private.signal_trip(),
  itinit_private.signal_editor(),itinit_private.signal_interest(),
  public.itinit_view_link(text),public.itinit_reset_link(text),
  public.itinit_delete_trip(text),public.itinit_leave_trip(text) from public,anon,authenticated;
grant execute on function public.itinit_view_link(text),public.itinit_reset_link(text),
  public.itinit_delete_trip(text),public.itinit_leave_trip(text) to authenticated;

commit;
