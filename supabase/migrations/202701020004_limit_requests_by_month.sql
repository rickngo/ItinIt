-- Google gives 10,000 of each kind a month without charge, and starts a new month at midnight in California. Requests stay
-- counted when somebody deletes their account, because Google has counted them too.
begin;

alter table itinit_private.map_requests
  drop constraint map_requests_pkey,
  alter column account_id drop not null,
  add unique (day,kind,account_id),
  drop constraint map_requests_account_id_fkey,
  add constraint map_requests_account_id_fkey foreign key (account_id) references auth.users on delete set null;

create or replace function public.itinit_count_map_requests(p_kind text, p_wanted integer) returns integer
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  everyone_a_month constant integer:=7000;
  everyone_a_day constant integer:=1500;
  each_person_a_day constant integer:=750;
  allowed integer;
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('itinit map ' || p_kind));
  select least(p_wanted,everyone_a_month-coalesce(sum(requests),0),
      everyone_a_day-coalesce(sum(requests) filter (where day=today),0),
      each_person_a_day-coalesce(sum(requests) filter (where day=today and account_id=who),0))
    into allowed from itinit_private.map_requests where day>=date_trunc('month',today)::date and kind=p_kind;
  if allowed is null or allowed<1 then return 0; end if;
  insert into itinit_private.map_requests as r values(today,p_kind,who,allowed)
    on conflict (day,kind,account_id) do update set requests=r.requests+excluded.requests;
  return allowed;
end $$;

commit;
