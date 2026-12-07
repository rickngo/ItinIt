begin;

create schema itinit_private;
revoke all on schema itinit_private from public, anon, authenticated;

create table itinit_private.trips (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  document jsonb not null,
  revision integer not null default 1,
  view_hash bytea unique,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(document) = 'object' and document ? 'id' and document->>'id' = id)
);
create index trips_owner on itinit_private.trips (owner_id);

create table itinit_private.editors (
  trip_id text not null references itinit_private.trips(id) on delete cascade,
  email text not null,
  account_id uuid references auth.users(id) on delete cascade,
  primary key (trip_id, email),
  unique (trip_id, account_id)
);
create index editors_account on itinit_private.editors (account_id);
create index editors_pending on itinit_private.editors (email) where account_id is null;

alter table itinit_private.trips enable row level security;
alter table itinit_private.editors enable row level security;

-- All browser access goes through the narrowly granted functions below.
create function itinit_private.require_owner(p_id text) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from itinit_private.trips where id = p_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Trip owner access required' using errcode = '42501'; end if;
end $$;

create function public.itinit_load_trips() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  verified_email text;
begin
  if account is null then raise exception 'Sign in to open your trips' using errcode = '42501'; end if;
  select lower(email) into verified_email from auth.users
    where id = account and email_confirmed_at is not null;
  update itinit_private.editors e set account_id = account
    where e.account_id is null and e.email = verified_email
      and not exists (select 1 from itinit_private.editors a where a.trip_id = e.trip_id and a.account_id = account);
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'trip', t.document, 'revision', t.revision, 'role', case when t.owner_id = account then 'owner' else 'editor' end
  ) order by t.created_at, t.id), '[]'::jsonb)
  from itinit_private.trips t where t.owner_id = account or exists (
    select 1 from itinit_private.editors e where e.trip_id = t.id and e.account_id = account
  ));
end $$;

create function public.itinit_save_trip(p_trip jsonb, p_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  trip_key text := p_trip->>'id';
  stored itinit_private.trips;
begin
  if account is null then raise exception 'Sign in to save this trip' using errcode = '42501'; end if;
  if jsonb_typeof(p_trip) is distinct from 'object' or nullif(trip_key, '') is null
    or nullif(trim(p_trip->>'title'), '') is null or jsonb_typeof(p_trip->'items') is distinct from 'array'
    then raise exception 'Invalid trip' using errcode = '22023'; end if;

  if p_revision is null then
    insert into itinit_private.trips(id, owner_id, document) values(trip_key, account, p_trip)
      on conflict (id) do nothing returning * into stored;
    if not found then raise exception 'Trip changed' using errcode = '40001'; end if;
  else
    -- Save and membership changes lock the same trip row. A removed editor cannot save after removal commits.
    select * into stored from itinit_private.trips where id = trip_key for update;
    if not found or (stored.owner_id <> account and not exists (
      select 1 from itinit_private.editors e where e.trip_id = trip_key and e.account_id = account
    )) then raise exception 'Trip edit access required' using errcode = '42501'; end if;
    if stored.revision <> p_revision then raise exception 'Trip changed' using errcode = '40001'; end if;
    update itinit_private.trips set document = p_trip, revision = revision + 1 where id = trip_key returning * into stored;
  end if;
  return jsonb_build_object('trip', stored.document, 'revision', stored.revision,
    'role', case when stored.owner_id = account then 'owner' else 'editor' end);
end $$;

create function public.itinit_invite_editor(p_id text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare address text := lower(trim(p_email));
begin
  perform itinit_private.require_owner(p_id);
  if address is null or length(address) > 254 or address !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    then raise exception 'Enter a valid email address' using errcode = '22023'; end if;
  if exists (select 1 from auth.users where id = auth.uid() and lower(email) = address)
    then raise exception 'This account already owns the trip' using errcode = '22023'; end if;
  insert into itinit_private.editors(trip_id, email) values(p_id, address) on conflict do nothing;
end $$;

create function public.itinit_list_editors(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform itinit_private.require_owner(p_id);
  return (select coalesce(jsonb_agg(jsonb_build_object('email', email, 'accepted', account_id is not null)
    order by email), '[]'::jsonb) from itinit_private.editors where trip_id = p_id);
end $$;

create function public.itinit_remove_editor(p_id text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform itinit_private.require_owner(p_id);
  delete from itinit_private.editors where trip_id = p_id and email = lower(trim(p_email));
end $$;

create function public.itinit_enable_link(p_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set view_hash = sha256(convert_to(token, 'UTF8')) where id = p_id;
  return token;
end $$;

create function public.itinit_revoke_link(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform itinit_private.require_owner(p_id);
  update itinit_private.trips set view_hash = null where id = p_id;
end $$;

-- A public read returns a fresh allowlisted document, never the stored JSON.
create function public.itinit_read_link(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'title', t.document->'title', 'destination', t.document->'destination',
    'startDate', t.document->'startDate', 'endDate', t.document->'endDate', 'timeZone', t.document->'timeZone',
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', item->'id', 'title', item->'title', 'category', item->'category', 'location', item->'location',
      'date', item->'date', 'endDate', item->'endDate', 'time', item->'time', 'endTime', item->'endTime',
      'notes', '', 'url', '', 'booked', false
    ) order by ordinal), '[]'::jsonb)
    from jsonb_array_elements(t.document->'items') with ordinality as entries(item, ordinal)
    where nullif(item->>'date', '') is not null)
  ) from itinit_private.trips t where length(p_token) = 64 and t.view_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

revoke all on function public.itinit_load_trips(), public.itinit_save_trip(jsonb,integer),
  public.itinit_invite_editor(text,text), public.itinit_list_editors(text), public.itinit_remove_editor(text,text),
  public.itinit_enable_link(text), public.itinit_revoke_link(text), public.itinit_read_link(text)
  from public, anon, authenticated;
grant execute on function public.itinit_load_trips(), public.itinit_save_trip(jsonb,integer),
  public.itinit_invite_editor(text,text), public.itinit_list_editors(text), public.itinit_remove_editor(text,text),
  public.itinit_enable_link(text), public.itinit_revoke_link(text) to authenticated;
grant execute on function public.itinit_read_link(text) to anon, authenticated;

commit;
