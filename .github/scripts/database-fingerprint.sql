select md5(string_agg(x,E'\n' order by x collate "C")) hash,count(*) n from (
 select 'f '||p.oid::regprocedure||' '||pg_get_function_arguments(p.oid)||' returns '||pg_get_function_result(p.oid)||' '||md5(prosrc)||' '||prosecdef::text||provolatile::text||coalesce(proconfig::text,'')||' '||(select coalesce(string_agg(r,',' order by r),'') from unnest(array['anon','authenticated']) r where has_function_privilege(r,p.oid,'execute')) x from pg_proc p where pronamespace='itinit_private'::regnamespace or proname like 'itinit%'
 union all select 'c '||c.relname||'.'||attname||' '||format_type(atttypid,atttypmod)||attnotnull::text||coalesce(pg_get_expr(adbin,adrelid),'') from pg_attribute a join pg_class c on c.oid=attrelid left join pg_attrdef on adrelid=attrelid and adnum=attnum where relnamespace='itinit_private'::regnamespace and relkind in ('r','c') and attnum>0 and not attisdropped
 union all select 'd '||typname||' '||format_type(typbasetype,typtypmod)||typnotnull::text||coalesce(typdefault,'') from pg_type where typtype='d' and typnamespace='itinit_private'::regnamespace
 union all select 'k '||case when conrelid=0 then contypid::regtype::text else conrelid::regclass::text end||' '||pg_get_constraintdef(oid) from pg_constraint where connamespace='itinit_private'::regnamespace and contype<>'n'
 union all select 'i '||indexdef from pg_indexes where schemaname='itinit_private'
 union all select 't '||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace='itinit_private'::regnamespace)
 union all select 'r '||relname::text||relrowsecurity::text from pg_class where relkind='r' and relnamespace='itinit_private'::regnamespace
 union all select 'g '||relname||' '||role||' '||"right" from pg_class,unnest(array['anon','authenticated']) role,unnest(array['select','insert','update','delete','truncate','references','trigger']) "right" where relkind='r' and relnamespace='itinit_private'::regnamespace and has_table_privilege(role,pg_class.oid,"right")
 union all select 's '||role from unnest(array['anon','authenticated']) role where has_schema_privilege(role,'itinit_private','usage')
 union all select 'p '||policyname||cmd||roles::text||coalesce(qual,'') from pg_policies where policyname like 'Accounts receive%'
) q
