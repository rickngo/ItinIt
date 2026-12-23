begin;

-- Choices that follow a person between devices. An empty one leaves the device's own in place.
create table itinit_private.account_settings (
  account_id uuid primary key references auth.users(id) on delete cascade,
  design text check (design ~ '^[a-z]{1,30}$'),
  dark boolean,
  illustration boolean,
  home_zone text check (home_zone ~ '^[A-Za-z0-9_+/-]{1,64}$'),
  home_airport text check (home_airport ~ '^[A-Z]{3}$')
);
alter table itinit_private.account_settings enable row level security;

create function public.itinit_account_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_strip_nulls(jsonb_build_object('design',design,'dark',dark,
    'illustration',illustration,'homeZone',home_zone,'homeAirport',home_airport))
    from itinit_private.account_settings where account_id=auth.uid()),'{}')
$$;

-- Changes only the choices it is given, so two devices can't undo each other's.
create function public.itinit_save_settings(p_settings jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then
    raise exception 'Check these settings' using errcode='22023'; end if;
  insert into itinit_private.account_settings(account_id) values(who) on conflict do nothing;
  update itinit_private.account_settings set
    design=case when p_settings ? 'design' then p_settings->>'design' else design end,
    dark=case when p_settings ? 'dark' then (p_settings->>'dark')::boolean else dark end,
    illustration=case when p_settings ? 'illustration'
      then (p_settings->>'illustration')::boolean else illustration end,
    home_zone=case when p_settings ? 'homeZone' then nullif(p_settings->>'homeZone','') else home_zone end,
    home_airport=case when p_settings ? 'homeAirport'
      then nullif(p_settings->>'homeAirport','') else home_airport end
    where account_id=who;
  return public.itinit_account_settings();
end $$;

-- An editor who takes over a trip stops being an editor, and stays the same traveler.
create or replace function itinit_private.unlink_editor() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select from itinit_private.trips where id=old.trip_id and owner_id=old.account_id)
    then return old; end if;
  delete from itinit_private.traveler_links
    where trip_id=old.trip_id and account_id=old.account_id;
  if found then
    update itinit_private.trips set revision=revision+1 where id=old.trip_id;
  end if;
  return old;
end $$;

-- Permanent. A trip that somebody else joined passes to the person chosen for it, as
-- {"trip ID": "account ID"}. The other trips go with the account.
create function public.itinit_delete_account(p_heirs jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t record;
  heir uuid;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  -- The same lock as saving and joining, in the same order as loading.
  for t in select tr.id,tr.owner_id from itinit_private.trips tr where tr.owner_id=who or exists(
      select from itinit_private.editors e where e.trip_id=tr.id and e.account_id=who)
    order by tr.id for update of tr
  loop
    if t.owner_id<>who then
      delete from itinit_private.editors where trip_id=t.id and account_id=who;
    elsif exists(select from itinit_private.editors where trip_id=t.id and account_id is not null) then
      select account_id into heir from itinit_private.editors
        where trip_id=t.id and account_id::text=p_heirs->>t.id;
      if not found then
        raise exception 'Someone joined or left one of your trips. Choose again who takes it over.'
          using errcode='40001';
      end if;
      update itinit_private.trips set owner_id=heir,revision=revision+1 where id=t.id;
      delete from itinit_private.editors where trip_id=t.id and account_id=heir;
    end if;
  end loop;
  delete from auth.users where id=who;
end $$;

revoke all on function public.itinit_account_settings(),public.itinit_save_settings(jsonb),
  public.itinit_delete_account(jsonb) from public,anon,authenticated;
grant execute on function public.itinit_account_settings(),public.itinit_save_settings(jsonb),
  public.itinit_delete_account(jsonb) to authenticated;

commit;
