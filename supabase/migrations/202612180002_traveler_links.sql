begin;

-- The roster owns participation. Only these private rows represent accounts.
create table itinit_private.traveler_links (
  trip_id text not null references itinit_private.trips(id) on delete cascade,
  traveler_id text not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  primary key (trip_id, traveler_id),
  unique (trip_id, account_id)
);
create table itinit_private.removed_travelers (
  trip_id text not null references itinit_private.trips(id) on delete cascade,
  traveler_id text not null,
  primary key (trip_id, traveler_id)
);
alter table itinit_private.traveler_links enable row level security;
alter table itinit_private.removed_travelers enable row level security;
alter table itinit_private.editors add column decided boolean not null default false;

-- Interpret Phase 3.5 IDs once, and only for accounts with current access.
-- Never rewrite the IDs in paths, visits, stays, nights or legs.
insert into itinit_private.traveler_links
select t.id, 'member-' || m.account_id, m.account_id
from itinit_private.trips t
cross join lateral (
  select t.owner_id as account_id union
  select account_id from itinit_private.editors where trip_id=t.id and account_id is not null
) m
where exists (select from jsonb_array_elements(t.document->'travelers') r
              where r->>'id'='member-' || m.account_id);

update itinit_private.editors e set decided=true where exists (
  select from itinit_private.traveler_links l where l.trip_id=e.trip_id and l.account_id=e.account_id
);

-- itinit_remove_editor already takes the trip lock. Cover account deletion too.
create function itinit_private.unlink_editor() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from itinit_private.traveler_links
    where trip_id=old.trip_id and account_id=old.account_id;
  if found then
    update itinit_private.trips set revision=revision+1 where id=old.trip_id;
  end if;
  return old;
end $$;
create trigger unlink_editor after delete on itinit_private.editors
  for each row execute function itinit_private.unlink_editor();

create function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'trip',itinit_private.document(t), 'revision',t.revision,
    'role',case when t.owner_id=auth.uid() then 'owner' else 'editor' end,
    'access',jsonb_build_object(
      'linkedIds',coalesce(jsonb_agg(l.traveler_id order by l.traveler_id),'[]'),
      'selfId',max(l.traveler_id) filter (where l.account_id=auth.uid()),
      'prompt',exists(select from itinit_private.editors e
        where e.trip_id=t.id and e.account_id=auth.uid() and not e.decided)
        and count(*) filter (where l.account_id=auth.uid())=0
        and count(*) < coalesce(jsonb_array_length(t.document->'travelers'),0)
    )
  ) from itinit_private.traveler_links l where l.trip_id=t.id
$$;

create or replace function public.itinit_load_trips() returns jsonb
language plpgsql security definer set search_path='' as $$
declare account uuid:=auth.uid(); verified_email text;
begin
  if account is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select lower(email) into verified_email from auth.users where id=account and email_confirmed_at is not null;
  update itinit_private.editors e set account_id=account where e.account_id is null and e.email=verified_email
    and not exists(select from itinit_private.editors a where a.trip_id=e.trip_id and a.account_id=account);
  -- Joining with no available profiles is final too. Don't interrupt a later planning session.
  update itinit_private.editors e set decided=true from itinit_private.trips t
    where e.trip_id=t.id and e.account_id=account and not e.decided and (
      exists(select from itinit_private.traveler_links l where l.trip_id=t.id and l.account_id=account)
      or not exists(select from jsonb_array_elements(t.document->'travelers') r where not exists(
        select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=r->>'id')));
  return (select coalesce(jsonb_agg(itinit_private.workspace(t) order by t.created_at,t.id),'[]')
    from itinit_private.trips t where t.owner_id=account or exists(
      select from itinit_private.editors e where e.trip_id=t.id and e.account_id=account));
end $$;

alter function public.itinit_save_trip(jsonb,integer) rename to save_trip_with_transport;
alter function public.save_trip_with_transport(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.save_trip_with_transport(jsonb,integer) from public,anon,authenticated;

-- Keep older clients and ordinary writes from deleting, replacing or resurrecting a profile.
create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  key text:=p_trip->>'id';
  previous jsonb;
  stored itinit_private.trips;
begin
  if p_revision is not null then
    select document->'travelers' into previous from itinit_private.trips where id=key for update;
  end if;
  perform itinit_private.save_trip_with_transport(p_trip,p_revision);
  select * into strict stored from itinit_private.trips where id=key;
  if exists(select from jsonb_array_elements(previous) r where not exists(
    select from jsonb_array_elements(stored.document->'travelers') n where n=r))
    or exists(select from jsonb_array_elements(stored.document->'travelers') n
      join itinit_private.removed_travelers d on d.trip_id=key and d.traveler_id=n->>'id')
  then raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;

  -- A new cloud copy keeps the uploader's device profile. No later save can claim a name.
  if p_revision is null and exists(select from jsonb_array_elements(stored.document->'travelers') r
      where r->>'id'='member-' || auth.uid()) then
    insert into itinit_private.traveler_links values(key,'member-' || auth.uid(),auth.uid());
  end if;
  return itinit_private.workspace(stored);
end $$;

-- Check the stored version, including linked exceptions, backup hotels and pending tickets.
create function itinit_private.has_booking(doc jsonb, person text) returns boolean
language sql immutable set search_path='' as $$
  with legs as (
    select l from jsonb_array_elements(doc->'journeys') j, jsonb_array_elements(j->'legs') l
  ), hosts as (
    select p from jsonb_array_elements(doc->'splits') s, jsonb_array_elements(s->'paths') p
  )
  select exists(select from jsonb_array_elements(doc->'stays') s
    where jsonb_array_length(s->'bookings')>0 and (not s ? 'travelerIds' or (s->'travelerIds') ? person))
  or exists(select from legs where (l->'pending') ? 'booking'
    and (not l ? 'travelerIds' or (l->'travelerIds') ? person))
  or exists(select from jsonb_array_elements(doc->'visits') v
    left join legs on l->>'id'=v->>'id'
    left join hosts on (p->'visitIds') ? (v->>'id')
    where jsonb_array_length(v->'bookings')>0 and case
      when p is not null then coalesce((v#>'{attendance,include}') ? person,false)
        or ((p->'travelerIds') ? person and not coalesce((v#>'{attendance,exclude}') ? person,false))
      when l ? 'travelerIds' then (l->'travelerIds') ? person
      else true end)
$$;

-- All decisions serialize with membership changes and agenda writes. A failed switch
-- rolls back in full. The caller can only ever claim for auth.uid().
create function public.itinit_change_traveler(
  p_id text, p_revision integer, p_action text, p_traveler text,
  p_from text default null, p_trip jsonb default null, p_confirm_bookings boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips;
  mine text;
  linked uuid;
  roster jsonb;
begin
  select * into t from itinit_private.trips where id=p_id for update;
  if not found or who is null or (t.owner_id<>who and not exists(
    select from itinit_private.editors where trip_id=p_id and account_id=who
  )) then raise exception 'Trip edit access required' using errcode='42501'; end if;
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    return itinit_private.workspace(t);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001';
  end if;
  roster:=coalesce(t.document->'travelers','[]');
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  if p_action='create' then
    if mine is not null or p_trip->>'id' is distinct from p_id or p_traveler is null
      or exists(select from jsonb_array_elements(roster) r where r->>'id'=p_traveler)
      or not exists(select from jsonb_array_elements(p_trip->'travelers') r where r->>'id'=p_traveler)
      or jsonb_array_length(p_trip->'travelers')<>jsonb_array_length(roster)+1
    then raise exception 'Check the new traveler' using errcode='22023'; end if;
    perform public.itinit_save_trip(p_trip,p_revision);
  elsif not exists(select from jsonb_array_elements(roster) r where r->>'id'=p_traveler) then
    raise exception 'Traveler unavailable' using errcode='40001';
  end if;

  if p_action in ('claim','create','switch') then
    if linked is not null or mine is distinct from p_from
       or (p_action='switch') is distinct from (mine is not null)
    then raise exception 'Traveler link changed' using errcode='40001'; end if;
    insert into itinit_private.traveler_links values(p_id,p_traveler,who)
      on conflict (trip_id,account_id) do update set traveler_id=excluded.traveler_id;
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
  elsif p_action='unlink' then
    if linked is null then raise exception 'Traveler link changed' using errcode='40001'; end if;
    if linked<>who and t.owner_id<>who then
      raise exception 'Only the linked account or trip owner can unlink' using errcode='42501';
    end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='42501'; end if;
    if p_trip->>'id' is distinct from p_id or p_trip->'travelers' is distinct from
       (select coalesce(jsonb_agg(r order by n),'[]') from jsonb_array_elements(roster)
          with ordinality people(r,n) where r->>'id'<>p_traveler)
    then raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(itinit_private.document(t),p_traveler)
    then raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    perform itinit_private.save_trip_with_transport(p_trip,p_revision);
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;
  if p_action not in ('create','delete') then
    update itinit_private.trips set revision=revision+1 where id=p_id;
  end if;
  select * into strict t from itinit_private.trips where id=p_id;
  return itinit_private.workspace(t);
end $$;

revoke all on function public.itinit_save_trip(jsonb,integer),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean) from public,anon;
grant execute on function public.itinit_save_trip(jsonb,integer),
  public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean) to authenticated;

commit;
