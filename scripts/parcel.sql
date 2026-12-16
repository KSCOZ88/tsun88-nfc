-- Only apply on release. Existing progress remains intact.
begin;
create table tsun_hub.parcel_events (
 oid text not null, stage int not null check(stage between 0 and 5),
 stamp timestamptz not null, primary key(oid,stamp)
);
create table tsun_hub.parcel_mail (
 oid text not null, fingerprint text not null, status text not null check(status in ('sending','sent','failed')),
 started timestamptz not null default clock_timestamp(), primary key(oid,fingerprint)
);
revoke all on tsun_hub.parcel_events,tsun_hub.parcel_mail from public,anon,authenticated;
grant select,insert on tsun_hub.parcel_events to merchant_order_store;
grant select,insert,update on tsun_hub.parcel_mail to merchant_order_store;
insert into tsun_hub.parcel_events select oid,stage,stamp from tsun_hub.shipping where stamp is not null;
create function tsun_hub.record_parcel_stage() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' or old.stage is distinct from new.stage then
  insert into tsun_hub.parcel_events values(new.oid,new.stage,new.stamp);
 end if;
 return new;
end $$;
create trigger parcel_history after insert or update on tsun_hub.shipping for each row execute function tsun_hub.record_parcel_stage();
commit;