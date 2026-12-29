select md5(string_agg(x,E'\n' order by x collate "C")) hash,count(*) n from (
 select 'f '||p.oid::regprocedure||' '||md5(prosrc)||' '||prosecdef::text||provolatile::text||coalesce(proconfig::text,'')||' '||(select coalesce(string_agg(r,',' order by r),'') from unnest(array['anon','authenticated']) r where has_function_privilege(r,p.oid,'execute')) x from pg_proc p where pronamespace='itinit_private'::regnamespace or proname like 'itinit%'
 union all select 'c '||table_name||'.'||column_name||' '||data_type||is_nullable||coalesce(column_default,'') from information_schema.columns where table_schema='itinit_private'
 union all select 'k '||conrelid::regclass||' '||pg_get_constraintdef(oid) from pg_constraint where connamespace='itinit_private'::regnamespace and contype<>'n'
 union all select 'i '||indexdef from pg_indexes where schemaname='itinit_private'
 union all select 't '||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace='itinit_private'::regnamespace)
 union all select 'r '||relname::text||relrowsecurity::text from pg_class where relkind='r' and relnamespace='itinit_private'::regnamespace
 union all select 'p '||policyname||cmd||roles::text||coalesce(qual,'') from pg_policies where policyname like 'Accounts receive%'
) q
