begin;

-- What people report from the app, with a picture of the page if they add one. The app can only
-- add to it. Reading it, and its status and comment, take SQL on the database itself.
create table itinit_private.feedback (
  id uuid primary key,
  account_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now(),
  message text not null check (length(message) <= 5000 and message ~ '\S'),
  trip_id text,
  section text not null check (section in ('agenda','activity','stay','transport')),
  app_version text not null check (length(app_version) <= 100),
  browser text not null check (length(browser) <= 500),
  screenshot text check (length(screenshot) <= 300000
    and screenshot ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
  status text not null default 'new' check (status in ('new','planned','fixed','closed')),
  comment text,
  changed_at timestamptz not null default now()
);
create index on itinit_private.feedback(account_id,sent_at);
alter table itinit_private.feedback enable row level security;

-- Pictures can show a trip's details, so they go once a report is dealt with.
create function itinit_private.feedback_changed() returns trigger
language plpgsql set search_path='' as $$
begin
  new.changed_at:=now();
  if new.status in ('fixed','closed') then new.screenshot:=null; end if;
  return new;
end $$;
create trigger feedback_changed before update on itinit_private.feedback
  for each row execute function itinit_private.feedback_changed();

-- The database itself says who sent it and when. Sending the same report again adds nothing.
create function public.itinit_send_feedback(p_report uuid,p_message text,p_trip text,p_section text,
  p_version text,p_browser text,p_screenshot text default null) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_message is null or p_message !~ '\S' or length(p_message)>5000 then
    raise exception 'Write up to 5,000 characters' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('itinit feedback'));
  if exists(select from itinit_private.feedback where id=p_report and account_id=who) then return; end if;
  if (select count(*) from itinit_private.feedback where account_id=who and sent_at>now()-interval '1 day')>=100 then
    raise exception 'You sent a lot of feedback today. Try again tomorrow.' using errcode='22023'; end if;
  if (select count(*) from itinit_private.feedback where status in ('new','planned'))>=500 then
    raise exception 'Feedback is full right now. Try again in a few days.' using errcode='22023'; end if;
  insert into itinit_private.feedback(id,account_id,message,trip_id,section,app_version,browser,screenshot)
    values(p_report,who,p_message,
      (select t from itinit_private.trips_of(who) t where t=p_trip),
      p_section,p_version,p_browser,p_screenshot);
end $$;

revoke all on function itinit_private.feedback_changed(),public.itinit_send_feedback(uuid,text,text,text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.itinit_send_feedback(uuid,text,text,text,text,text,text) to authenticated;

commit;
