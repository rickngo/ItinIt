begin;

-- Joining, traveler links, a new owner and saves of a whole trip now note what they changed too, so
-- that friends get only that. Before, everybody loaded the whole trip again after one of these.

-- Every change to a trip ends here. It names the records it touched, as {"visits":["id"]}, and none
-- when only links or members changed. The size only has to be measured when the estimate gets too big.
create function itinit_private.raise_revision(key text,touched jsonb default '{}',added integer default null)
returns itinit_private.trips language plpgsql set search_path='' as $$
declare
  t itinit_private.trips;
  since integer;
  size integer;
begin
  select * into strict t from itinit_private.trips where id=key;
  since:=itinit_private.noted_since(t);
  size:=t.size_at_most+coalesce(added,1000*jsonb_array_length(jsonb_path_query_array(touched,'$.*[*]')));
  if t.noted_revision<>t.revision then
    delete from itinit_private.changes where trip_id=key;
    size:=null;
  end if;
  if size is null or size>2000000 then size:=length(itinit_private.document(t)::text); end if;
  insert into itinit_private.changes(trip_id,collection,record_id,revision)
    select distinct key,k,id,t.revision+1 from jsonb_each(touched) e(k,ids),jsonb_array_elements_text(ids) id
    on conflict (trip_id,collection,record_id) do update set revision=excluded.revision;
  update itinit_private.trips
    set revision=revision+1,noted_revision=revision+1,changes_since=since,size_at_most=size
    where id=key returning * into t;
  return t;
end $$;

-- The records that differ between two versions of a trip, and the details of the trip itself.
create function itinit_private.differences(old jsonb,new jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_object_agg(k,ids),'{}') from (
    select k,jsonb_agg(coalesce(a->>'id',b->>'id')) ids
      from unnest(array['travelers','activities','modes','splits','visits','dayIdeas','stays','journeys',
        'nightOverrides']) k,lateral (
          select a,b from itinit_private.list(old->k) a full join itinit_private.list(new->k) b
            on a->>'id'=b->>'id' where a is distinct from b) rows
      group by k
    union all select 'details',jsonb_agg(k) from unnest(array['title','destination','startDate','endDate',
      'timeZone']) k where old->k is distinct from new->k having count(*)>0) found
$$;

create or replace function itinit_private.apply_change(t itinit_private.trips,change jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare
  lists constant text[]:=array['travelers','activities','modes','splits','visits','dayIdeas','stays',
    'journeys','nightOverrides'];
  doc jsonb;
  touched jsonb;
begin
  if exists(select from itinit_private.changed_records(change) where id is null
    or collection<>all(lists || 'details'::text)
    or (collection='details' and id<>all(array['title','destination','startDate','endDate','timeZone']))) then
    raise exception 'Invalid change' using errcode='22023'; end if;
  if exists(select from itinit_private.changed_records(change) r
      left join itinit_private.travelers old on old.trip_id=t.id and old.id=r.id
    where collection='travelers' and (data is null or data->>'name'<>old.name or exists(
      select from itinit_private.removed_travelers d where d.trip_id=t.id and d.traveler_id=r.id))) then
    raise exception 'Traveler changed. Use Manage travelers.' using errcode='40001'; end if;

  doc:=jsonb_build_object('schemaVersion',3,'id',t.id,'title',t.title,'destination',t.destination,
      'startDate',t.start_date,'endDate',t.end_date,'timeZone',t.time_zone)
    || coalesce(change->'details','{}')
    || (select jsonb_object_agg(k,coalesce(change#>array['records',k,'saved'],'[]')) from unnest(lists) k);
  select coalesce(jsonb_object_agg(collection,ids),'{}') into touched from (
    select collection,jsonb_agg(id) ids from itinit_private.changed_records(change)
      where collection<>'details' group by collection) k;
  perform itinit_private.check_document(doc);
  perform itinit_private.write_trip(doc,touched);

  t:=itinit_private.raise_revision(t.id,touched || case when change->'details'<>'{}' then jsonb_build_object(
    'details',(select jsonb_agg(k) from jsonb_object_keys(change->'details') k)) else '{}' end,length(change::text));
  if t.size_at_most>2000000 then
    raise exception 'This trip is too large to save. Shorten its notes or delete saved activities.'
      using errcode='22023'; end if;
  return itinit_private.check_trip(t.id);
end $$;

create or replace function itinit_private.replace_trip(doc jsonb) returns itinit_private.trips
language plpgsql set search_path='' as $$
declare touched jsonb;
begin
  perform itinit_private.check_document(doc);
  select itinit_private.differences(itinit_private.document(t),doc) into touched
    from itinit_private.trips t where id=doc->>'id';
  perform itinit_private.write_trip(doc);
  perform itinit_private.raise_revision(doc->>'id',touched,length(doc::text));
  return itinit_private.check_trip(doc->>'id');
end $$;

create or replace function public.itinit_change_traveler(
  p_id text,p_revision integer,p_action text,p_traveler text,
  p_from text default null,p_trip jsonb default null,p_confirm_bookings boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips:=itinit_private.lock_trip(p_id);
  mine text;
  linked uuid;
begin
  if p_action='dismiss' then
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
    update itinit_private.traveler_links set automatic=false where trip_id=p_id and account_id=who;
    return itinit_private.workspace(t);
  end if;
  if t.revision is distinct from p_revision then
    raise exception 'Trip changed. Review the latest travelers.' using errcode='40001'; end if;
  select traveler_id into mine from itinit_private.traveler_links where trip_id=p_id and account_id=who;
  select account_id into linked from itinit_private.traveler_links
    where trip_id=p_id and traveler_id=p_traveler;
  if exists(select from itinit_private.travelers where trip_id=p_id and id=p_traveler)
    is distinct from (p_action<>'create') then
    raise exception 'Traveler unavailable' using errcode='40001'; end if;

  if p_action='create' and (p_trip->>'id'=p_id and mine is null
    and p_traveler=any(itinit_private.ids(p_trip->'travelers'))
    and jsonb_array_length(p_trip->'travelers')=1+(
      select count(*) from itinit_private.travelers where trip_id=p_id)) is not true then
    raise exception 'Check the new traveler' using errcode='22023'; end if;

  if p_action='create' then t:=itinit_private.update_trip(p_trip,p_revision); end if;
  if p_action in ('claim','create','switch') then
    if linked is not null or mine is distinct from p_from
      or (p_action='switch') is distinct from (mine is not null) then
      raise exception 'Traveler link changed' using errcode='40001'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and account_id=who;
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,custom_name)
      select p_id,id,who,p_action='create' and name<>itinit_private.person(who)->>'name'
        from itinit_private.travelers where trip_id=p_id and id=p_traveler;
    update itinit_private.editors set decided=true where trip_id=p_id and account_id=who;
  elsif p_action='unlink' then
    if linked is null then raise exception 'Traveler link changed' using errcode='40001'; end if;
    if who not in (linked,t.owner_id) then
      raise exception 'Only the linked account or trip owner can unlink' using errcode='42501'; end if;
    delete from itinit_private.traveler_links where trip_id=p_id and traveler_id=p_traveler;
  elsif p_action='delete' then
    if linked is not null then raise exception 'Unlink this traveler first' using errcode='42501'; end if;
    if p_trip->>'id' is distinct from p_id or p_trip->'travelers' is distinct from (
      select coalesce(jsonb_agg(r order by n),'[]')
        from itinit_private.list(itinit_private.document(t)->'travelers') with ordinality people(r,n)
        where r->>'id'<>p_traveler) then
      raise exception 'Check the remaining travelers' using errcode='22023'; end if;
    if p_confirm_bookings is not true and itinit_private.has_booking(p_id,p_traveler) then
      raise exception 'Confirm the affected bookings' using errcode='22023'; end if;
    insert into itinit_private.removed_travelers values(p_id,p_traveler);
    t:=itinit_private.replace_trip(p_trip);
  else
    raise exception 'Unknown traveler action' using errcode='22023';
  end if;

  if p_action not in ('create','delete') then
    t:=itinit_private.raise_revision(p_id);
  end if;
  return itinit_private.workspace(t);
end $$;

create or replace function public.itinit_assign_traveler(p_id text,p_revision integer,p_traveler text,p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t itinit_private.trips;
begin
  perform itinit_private.require_owner(p_id);
  select * into strict t from itinit_private.trips where id=p_id;
  if (t.revision=p_revision and exists(
    select from itinit_private.travelers where trip_id=p_id and id=p_traveler)) is not true then
    raise exception 'Review the latest travelers' using errcode='40001'; end if;
  if (p_account in (select itinit_private.members(p_id))) is not true then
    raise exception 'Choose a current trip member' using errcode='42501'; end if;
  delete from itinit_private.traveler_links where trip_id=p_id
    and (traveler_id=p_traveler or account_id=p_account);
  insert into itinit_private.traveler_links(trip_id,traveler_id,account_id) values(p_id,p_traveler,p_account);
  update itinit_private.editors set decided=true where trip_id=p_id and account_id=p_account;
  t:=itinit_private.raise_revision(p_id);
  return itinit_private.workspace(t);
end $$;

create or replace function public.itinit_join_trip(p_token text) returns text
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t itinit_private.trips;
  added text:=gen_random_uuid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into t from itinit_private.trips where invite_token=p_token for update;
  if not found then
    raise exception 'This invite link no longer works. Ask for a new one.' using errcode='22023'; end if;
  if who in (select itinit_private.members(t.id)) then return t.id; end if;
  if exists(select from itinit_private.travelers r where trip_id=t.id and not exists(
    select from itinit_private.traveler_links l where l.trip_id=t.id and l.traveler_id=r.id)) then
    insert into itinit_private.editors(trip_id,account_id) values(t.id,who);
  else
    insert into itinit_private.editors(trip_id,account_id,decided) values(t.id,who,true);
    perform itinit_private.add_traveler(t.id,who,added);
    insert into itinit_private.traveler_links(trip_id,traveler_id,account_id,automatic)
      values(t.id,added,who,true);
    perform itinit_private.raise_revision(t.id,jsonb_build_object('travelers',jsonb_build_array(added))
      || (select coalesce(jsonb_object_agg('splits',ids),'{}') from (
        select jsonb_agg(id) ids from itinit_private.splits where trip_id=t.id having count(*)>0) k));
  end if;
  return t.id;
end $$;

create or replace function public.itinit_delete_account(p_heirs jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  t record;
  heir uuid;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  for t in select id,owner_id from itinit_private.trips
    where id in (select itinit_private.trips_of(who)) order by id for update
  loop
    if t.owner_id<>who then
      delete from itinit_private.editors where trip_id=t.id and account_id=who;
    elsif exists(select from itinit_private.editors where trip_id=t.id) then
      select account_id into heir from itinit_private.editors
        where trip_id=t.id and account_id::text=p_heirs->>t.id;
      if not found then
        raise exception 'Someone joined or left one of your trips. Choose again who takes it over.'
          using errcode='40001'; end if;
      update itinit_private.trips set owner_id=heir where id=t.id;
      perform itinit_private.raise_revision(t.id);
      delete from itinit_private.editors where trip_id=t.id and account_id=heir;
    end if;
  end loop;
  delete from auth.users where id=who;
end $$;

revoke all on function itinit_private.raise_revision(text,jsonb,integer),
  itinit_private.differences(jsonb,jsonb) from public,anon,authenticated;

commit;
