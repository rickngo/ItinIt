-- Finding an address takes two requests to Google, a search and a place lookup, and Google counts each on its own.
begin;

alter table itinit_private.map_requests
  drop constraint map_requests_kind_check,
  add constraint map_requests_kind_check check (kind in ('map','suggestions','search','place'));

commit;
