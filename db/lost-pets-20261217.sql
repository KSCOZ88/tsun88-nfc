-- Existing NFC links remain unchanged. Give each lost episode its own public identifier.
set local lock_timeout='4s';
alter table tsun_hub.missing_pet
 add column trail_id text unique,
 add column listed boolean not null default false,
 add column district text not null default '',
 add column thumbnail text not null default '',
 add column last_tip timestamptz,
 add column last_tip_notice timestamptz,
 add column opened_at timestamptz not null default now(),
 add constraint lost_thumb_size check(length(thumbnail)<=11500);
update tsun_hub.missing_pet set trail_id=replace(gen_random_uuid()::text,'-','')||substr(md5(gen_random_uuid()::text),1,16) where active;
create table tsun_hub.lost_returned(
 trail_id text primary key,
 pet_name text not null
);
create table tsun_hub.lost_tips(
 tip_id uuid primary key default gen_random_uuid(),
 trail_id text not null,
 created timestamptz not null default clock_timestamp(),
 sender text not null,
 content jsonb not null check(octet_length(content::text)<205000)
);
create index lost_tip_lookup on tsun_hub.lost_tips(trail_id,created desc);
revoke all on tsun_hub.lost_returned,tsun_hub.lost_tips from public,anon,authenticated;
alter table tsun_hub.lost_returned enable row level security;
alter table tsun_hub.lost_tips enable row level security;
grant select,insert on tsun_hub.lost_returned to merchant_order_store;
grant select,insert,delete on tsun_hub.lost_tips to merchant_order_store;
create policy lost_returned_service on tsun_hub.lost_returned to merchant_order_store using(true) with check(true);
create policy lost_tip_service on tsun_hub.lost_tips to merchant_order_store using(true) with check(true);
create function tsun_hub.reset_lost() returns trigger language plpgsql security invoker set search_path='' as $body$
begin
 if old.active and not new.active and old.trail_id is not null then
  insert into tsun_hub.lost_returned(trail_id,pet_name)
    values(old.trail_id,coalesce(public.get_pet_profile(old.slug)->>'pet_name',''));
  delete from tsun_hub.lost_tips where trail_id=old.trail_id;
  new.trail_id=null; new.listed=false; new.district=''; new.thumbnail='';
  new.last_tip=null; new.last_tip_notice=null;
 end if;
 return new;
end;$body$;
revoke all on function tsun_hub.reset_lost() from public,anon,authenticated;
create trigger clear_closed_trail before update of active on tsun_hub.missing_pet for each row execute function tsun_hub.reset_lost();

create function tsun_hub.record_sighting(ref text,source_key text,payload jsonb)
 returns table (result text,notify_slug text,receipt uuid)
 language plpgsql security invoker set search_path='' as $body$
declare
 m tsun_hub.missing_pet%rowtype;
 stamp timestamptz:=clock_timestamp();
 send_notice boolean;
begin
 select * into m from tsun_hub.missing_pet where active and trail_id=ref for update;
 if not found or public.get_pet_profile(m.slug) is null then
   result='closed';return next;return;
 end if;
 if m.last_tip>stamp-interval '3 seconds' or
   (select count(*) from tsun_hub.lost_tips t where t.trail_id=ref and t.sender=source_key and t.created>stamp-interval '15 minutes')>=6
   or (select count(*) from tsun_hub.lost_tips t where t.trail_id=ref and t.created>stamp-interval '1 hour')>=150 then
   result='slow';return next;return;
 end if;
 insert into tsun_hub.lost_tips(trail_id,sender,content) values(ref,source_key,payload) returning tip_id into receipt;
 send_notice:=m.last_tip_notice is null or m.last_tip_notice<stamp-interval '2 minutes';
 update tsun_hub.missing_pet set last_tip=stamp,last_tip_notice=case when send_notice then stamp else last_tip_notice end
  where trail_id=ref;
 if send_notice then notify_slug=m.slug; end if;
 result='ok';return next;
end;$body$;
revoke all on function tsun_hub.record_sighting(text,text,jsonb) from public,anon,authenticated;
grant execute on function tsun_hub.record_sighting(text,text,jsonb) to merchant_order_store;