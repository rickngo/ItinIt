begin;

create or replace function public.itinit_account_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_strip_nulls(jsonb_build_object('design',design,'dark',dark,
    'illustration',illustration,'skipParentWarning',skip_parent_warning))
    from itinit_private.account_settings where account_id=auth.uid()),'{}')
$$;

create or replace function public.itinit_save_settings(p_settings jsonb) returns jsonb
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
    skip_parent_warning=case when p_settings ? 'skipParentWarning'
      then (p_settings->>'skipParentWarning')::boolean else skip_parent_warning end
    where account_id=who;
  return public.itinit_account_settings();
end $$;

alter table itinit_private.account_settings drop column home_airport;

commit;
