begin;

-- Account preferences live outside trip documents and are writable only by their owner.
create table itinit_private.account_names (
  account_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  preferred_name text not null,
  revision integer not null default 1
);
alter table itinit_private.account_names enable row level security;

create function itinit_private.clean_name(value text) returns text
language sql immutable set search_path='' as $$
  select trim(regexp_replace(value,'[[:space:]]+',' ','g'))
$$;

create function itinit_private.person(who uuid) returns jsonb
language sql stable set search_path='' as $$
  with source as (
    select raw_user_meta_data m from auth.users where id=who
  ), defaults as (
    select m, coalesce(nullif(itinit_private.clean_name(m->>'full_name'),''),
      nullif(itinit_private.clean_name(m->>'name'),''),'Traveler') full_name from source
  ), parts as (
    select coalesce(n.first_name, nullif(itinit_private.clean_name(m->>'given_name'),''), split_part(full_name,' ',1)) first_name,
      coalesce(n.last_name, nullif(itinit_private.clean_name(m->>'family_name'),''),
        case when m ? 'given_name' then '' else substr(full_name,length(split_part(full_name,' ',1))+2) end) last_name,
      coalesce(n.preferred_name,'') preferred_name, coalesce(n.revision,0) revision
    from defaults left join itinit_private.account_names n on n.account_id=who
  )
  select jsonb_build_object('first',first_name,'last',last_name,'preferred',preferred_name,
    'name',coalesce(nullif(preferred_name,''),first_name),'revision',revision) from parts
$$;

create function public.itinit_account_name() returns jsonb
language sql stable security definer set search_path='' as $$
  select itinit_private.person(auth.uid())
$$;

create function public.itinit_save_name(p_first text,p_last text,p_preferred text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  p_first:=itinit_private.clean_name(p_first);
  p_last:=itinit_private.clean_name(p_last);
  p_preferred:=itinit_private.clean_name(p_preferred);
  if nullif(p_first,'') is null or p_last is null or p_preferred is null then
    raise exception 'Enter your first or only name' using errcode='22023';
  end if;
  if p_revision=0 then
    insert into itinit_private.account_names(account_id,first_name,last_name,preferred_name)
      values(who,p_first,p_last,p_preferred) on conflict do nothing;
  else
    update itinit_private.account_names set first_name=p_first,last_name=p_last,
      preferred_name=p_preferred,revision=revision+1 where account_id=who and revision=p_revision;
  end if;
  if not found then raise exception 'Account name changed. Reopen settings to review it.' using errcode='40001'; end if;
  return itinit_private.person(who);
end $$;

-- Keep the original IDs and saved profile names. Presentation labels follow the
-- account, except when the person entered a different name just for this trip.
alter table itinit_private.traveler_links add column automatic boolean not null default false,
  add column custom_name boolean not null default false;

alter function itinit_private.workspace(itinit_private.trips) rename to workspace_base;
create function itinit_private.workspace(t itinit_private.trips) returns jsonb
language sql stable set search_path='' as $$
  with links as (
    select l.*, itinit_private.person(l.account_id) person from itinit_private.traveler_links l where trip_id=t.id
  )
  select itinit_private.workspace_base(t) || jsonb_build_object(
    'automatic',exists(select from links where account_id=auth.uid() and automatic),
    'labels',coalesce((select jsonb_agg(jsonb_build_object('id',traveler_id,
      'name',person->>'name','initial',upper(left(person->>'last',1)))) from links where not custom_name),'[]')
  ) || case when t.owner_id=auth.uid() then jsonb_build_object('members',(
    select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'name',itinit_private.person(u.id)->>'name',
      'travelerId',l.traveler_id) order by u.id<>t.owner_id,u.email)
    from (select t.owner_id id union select account_id from itinit_private.editors where trip_id=t.id) m
    join auth.users u on u.id=m.id left join links l on l.account_id=m.id
  )) else '{}'::jsonb end
$$;

-- The automatic addition changes only the roster and first path of each
-- existing split. Like addTravelers, it leaves explicit bookings and legs alone.
create function itinit_private.add_self(doc jsonb, who uuid, key text) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  person jsonb:=itinit_private.person(who);
  roster jsonb:=coalesce(doc->'travelers','[]');
  base text:=person->>'name';
  label text:=base;
  suffix integer:=1;
  splits jsonb;
begin
  if exists(select from jsonb_array_elements(roster) r where lower(trim(r->>'name'))=lower(base))
    and person->>'last'<>'' then
    base:=base || ' ' || upper(left(person->>'last',1)) || '.';
    label:=base;
  end if;
  while exists(select from jsonb_array_elements(roster) r where lower(trim(r->>'name'))=lower(label)) loop
    suffix:=suffix+1;
    label:=base || ' ' || suffix;
  end loop;
  select coalesce(jsonb_agg(jsonb_set(s,'{paths,0,travelerIds}',(s#>'{paths,0,travelerIds}') || to_jsonb(key))
    || jsonb_build_object('revision',(s->>'revision')::integer+1) order by n),'[]') into splits
    from jsonb_array_elements(doc->'splits') with ordinality x(s,n);
  return doc || jsonb_build_object('travelers',roster || jsonb_build_object(
    'id',key,'tripId',doc->>'id','revision',1,'name',label),'splits',splits);
end $$;

-- On a new trip the previous writer already links the uploader of a device
-- profile. Supply the creator profile only if the incoming copy has none.
alter function public.itinit_save_trip(jsonb,integer) rename to save_with_links;
alter function public.save_with_links(jsonb,integer) set schema itinit_private;
revoke all on function itinit_private.save_with_links(jsonb,integer) from public,anon,authenticated;
create function public.itinit_save_trip(p_trip jsonb,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare key text:='member-' || auth.uid();
begin
  if p_revision is null and not exists(select from jsonb_array_elements(p_trip->'travelers') r
      where r->>'id'=key) then
    p_trip:=itinit_private.add_self(p_trip,auth.uid(),key);
  end if;
  return itinit_private.save_with_links(p_trip,p_revision);
end $$;

create or replace function public.itinit_load_trips() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  address text;
  t itinit_private.trips;
  key text;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select lower(email) into address from auth.users where id=who and email_confirmed_at is not null;
  -- Lock trips in a consistent order before membership rows, just like revocation.
  -- Only the transaction accepting a pending invitation can add a traveler.
  for t in select tr.* from itinit_private.trips tr join itinit_private.editors e on e.trip_id=tr.id
    where e.email=address and e.account_id is null and tr.owner_id<>who order by tr.id for update of tr
  loop
    update itinit_private.editors e set account_id=who where e.trip_id=t.id and e.email=address
      and e.account_id is null and not exists(select from itinit_private.editors a
        where a.trip_id=t.id and a.account_id=who);
    if not found then continue; end if;
    if exists(select from jsonb_array_elements(t.document->'travelers') r where not exists(
        select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=r->>'id'))
      then continue; end if;
    key:=gen_random_uuid()::text;
    update itinit_private.trips set document=itinit_private.add_self(t.document,who,key),
      revision=revision+1 where id=t.id;
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,automatic)
      values(t.id,key,who,true);
    update itinit_private.editors set decided=true where trip_id=t.id and account_id=who;
  end loop;
  return (select coalesce(jsonb_agg(itinit_private.workspace(tr) order by tr.created_at,tr.id),'[]')
    from itinit_private.trips tr where tr.owner_id=who or exists(
      select from itinit_private.editors e where e.trip_id=tr.id and e.account_id=who));
end $$;

-- Keep all previous claim, switch, unlink, delete and booking checks.
alter function public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean) set schema itinit_private;
revoke all on function itinit_private.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean)
  from public,anon,authenticated;

create function public.itinit_change_traveler(
  p_id text, p_revision integer, p_action text, p_traveler text,
  p_from text default null, p_trip jsonb default null, p_confirm_bookings boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
begin
  result:=itinit_private.itinit_change_traveler(p_id,p_revision,p_action,p_traveler,p_from,p_trip,p_confirm_bookings);
  if p_action in ('switch','create','dismiss') then
    update itinit_private.traveler_links set automatic=false,custom_name=case
      when p_action='dismiss' then custom_name
      when p_action='create' then exists(select from jsonb_array_elements(p_trip->'travelers') r
        where r->>'id'=p_traveler and r->>'name'<>itinit_private.person(auth.uid())->>'name')
      else false end where trip_id=p_id and account_id=auth.uid();
    return (select itinit_private.workspace(t) from itinit_private.trips t where id=p_id);
  end if;
  return result;
end $$;

create function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if t.revision is distinct from p_revision or not exists(
    select from jsonb_array_elements(t.document->'travelers') r where r->>'id'=p_traveler)
    then raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if p_account is null or (p_account<>t.owner_id and not exists(
    select from itinit_private.editors where trip_id=p_id and account_id=p_account))
    then raise exception 'Choose a current trip member' using errcode='42501'; end if;
  -- Release both ends in this transaction. Never swap profiles, plans or access.
  delete from itinit_private.traveler_links where trip_id=p_id and
    (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  update itinit_private.trips set revision=revision+1 where id=p_id returning * into t;
  return itinit_private.workspace(t);
end $$;

revoke all on function public.itinit_account_name(),public.itinit_save_name(text,text,text,integer),
  public.itinit_save_trip(jsonb,integer),public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid) from public,anon;
grant execute on function public.itinit_account_name(),public.itinit_save_name(text,text,text,integer),
  public.itinit_save_trip(jsonb,integer),public.itinit_change_traveler(text,integer,text,text,text,jsonb,boolean),
  public.itinit_assign_traveler(text,integer,text,uuid) to authenticated;

commit;
