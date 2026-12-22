-- Finds an account's traveler without reading every link, and speeds up removing an account.
create index if not exists traveler_links_account_id_idx on itinit_private.traveler_links(account_id);
