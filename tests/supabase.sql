-- The parts of Supabase that the migrations use, for a database that isn’t on Supabase.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
-- The parts of Supabase Realtime that the migrations use.
create schema realtime;
grant usage on schema realtime to authenticated;
create table realtime.messages(n bigserial, topic text, extension text, payload jsonb, event text, private boolean);
alter table realtime.messages enable row level security;
grant select on realtime.messages to authenticated;
create function realtime.topic() returns text language sql stable as $$
  select nullif(current_setting('realtime.topic',true),'')
$$;
create function realtime.send(payload jsonb,event text,topic text,private boolean default true) returns void
language sql as $$
  insert into realtime.messages(topic,extension,payload,event,private) values(topic,'broadcast',payload,event,private)
$$;
insert into auth.users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
  'user'||i||'@example.test',now(),jsonb_build_object('full_name',case i
    when 1 then 'Kai' when 2 then 'John Park' else 'Alex Morgan' end)
  from generate_series(1,5) i;
-- The part of Supabase Cron that the migrations use.
create schema cron;
create table cron.job(jobname text, schedule text, command text);
create function cron.schedule(job_name text,schedule text,command text) returns bigint
language sql as $$ insert into cron.job values(job_name,schedule,command); select 1::bigint $$;
