begin;
do $$
begin
  execute (select 'truncate ' || string_agg(oid::regclass::text,',') from pg_class
    where relkind='r' and relnamespace='itinit_private'::regnamespace);
end $$;
-- The test users stay.
delete from auth.users where email is null or email not like '%@example.test';
commit;
