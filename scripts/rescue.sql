-- Apply only when approved for production, before deploying the owner API.
begin;
create table tsun_hub.missing_pet (
 slug text primary key,
 active boolean not null,
 area text not null check (length(area)<=48),
 seen text not null check (length(seen)<=16),
 note text not null check (length(note)<=90)
);
revoke all on tsun_hub.missing_pet from public, anon, authenticated;
grant select,insert,update on tsun_hub.missing_pet to merchant_order_store;
commit;
