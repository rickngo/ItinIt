begin;

create table itinit_private.activity_interests (
  trip_id text not null,
  activity_id text not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  primary key (trip_id, activity_id, account_id),
  foreign key (trip_id, activity_id)
    references itinit_private.agenda_records(trip_id, id) on delete cascade
);
create index activity_interests_account on itinit_private.activity_interests (account_id);
alter table itinit_private.activity_interests enable row level security;

create function public.itinit_activity_interests(p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare account uuid := auth.uid();
begin
  if account is null or not exists (
    select 1 from itinit_private.trips t where t.id = p_id and (
      t.owner_id = account or exists (
        select 1 from itinit_private.editors e where e.trip_id = t.id and e.account_id = account
      )
    )
  ) then raise exception 'Trip access required' using errcode = '42501'; end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'activityId', i.activity_id,
      'userId', i.account_id,
      'name', left(coalesce(
        nullif(trim(case when jsonb_typeof(u.raw_user_meta_data->'full_name') = 'string'
          then u.raw_user_meta_data->>'full_name' end), ''),
        nullif(trim(case when jsonb_typeof(u.raw_user_meta_data->'name') = 'string'
          then u.raw_user_meta_data->>'name' end), ''),
        'Traveler'
      ), 80)
    ) order by i.activity_id, i.account_id), '[]'::jsonb)
    from itinit_private.activity_interests i
    join itinit_private.trips t on t.id = i.trip_id
    join auth.users u on u.id = i.account_id
    where i.trip_id = p_id and (
      t.owner_id = i.account_id or exists (
        select 1 from itinit_private.editors e where e.trip_id = i.trip_id and e.account_id = i.account_id
      )
    )
  );
end $$;

create function public.itinit_set_activity_interest(p_id text, p_activity_id text, p_interested boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  trip itinit_private.trips;
begin
  if account is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  -- Use the same lock as itinerary edits and editor removal.
  select * into trip from itinit_private.trips where id = p_id for update;
  if not found or (trip.owner_id <> account and not exists (
    select 1 from itinit_private.editors e where e.trip_id = p_id and e.account_id = account
  )) then raise exception 'Trip access required' using errcode = '42501'; end if;

  if p_interested is null then raise exception 'Interest status required' using errcode = '22023'; end if;
  if trip.document->>'schemaVersion' is distinct from '2' then
    raise exception 'Save the trip before marking interest in this activity' using errcode = '22023';
  end if;
  if not exists (
    select 1 from itinit_private.agenda_records a
    where a.trip_id = p_id and a.id = p_activity_id and a.collection = 'activities'
  ) then raise exception 'Unknown activity' using errcode = '22023'; end if;

  if p_interested then
    insert into itinit_private.activity_interests (trip_id, activity_id, account_id)
      values (p_id, p_activity_id, account) on conflict do nothing;
  else
    delete from itinit_private.activity_interests i
      where i.trip_id = p_id and i.activity_id = p_activity_id and i.account_id = account;
  end if;

  return public.itinit_activity_interests(p_id);
end $$;

revoke all on function public.itinit_activity_interests(text), public.itinit_set_activity_interest(text,text,boolean)
  from public, anon, authenticated;
grant execute on function public.itinit_activity_interests(text), public.itinit_set_activity_interest(text,text,boolean)
  to authenticated;

commit;
