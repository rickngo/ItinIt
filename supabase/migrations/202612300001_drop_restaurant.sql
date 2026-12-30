begin;

-- Restaurant is no longer a subcategory of Food & drink. Kinds of food such as Ramen replaced it, and
-- those that had it are General.
do $$
declare changed record;
begin
  for changed in
    with cleared as (
      update itinit_private.activities set subcategory=null,revision=revision+1
        where kind='food' and subcategory='Restaurant' returning trip_id,id)
    select trip_id,jsonb_agg(id) ids from cleared group by trip_id
  loop
    perform itinit_private.raise_revision(changed.trip_id,jsonb_build_object('activities',changed.ids));
  end loop;
end $$;

commit;
