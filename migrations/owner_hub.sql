create schema tsun_hub;
revoke all on schema tsun_hub from public,anon,authenticated;
grant usage on schema tsun_hub to merchant_order_store,production_queue_writer;
create table tsun_hub.shipping(
 oid text primary key,stage int not null check(stage between 0 and 5),
 carrier text not null, tracking text not null, stamp timestamptz not null default now(),
 check(stage<4 or (carrier<>'' and tracking<>'')));
create table tsun_hub.challenges(
 scope text primary key, proof text not null, issued timestamptz not null default now(),
 attempts int not null default 0, hour_start timestamptz not null default now(), sends int not null default 1);
create table tsun_hub.alerts(
 slug text primary key references public.pet_profiles(public_slug) on delete cascade,
 oid text not null,recipient text not null);
revoke all on all tables in schema tsun_hub from public,anon,authenticated;
grant select,insert,update on tsun_hub.shipping,tsun_hub.challenges to merchant_order_store;
grant delete on tsun_hub.challenges to merchant_order_store;
-- Only canonical profile associations qualify. A submitted order_id alone is never proof.
create function tsun_hub.bound(o text) returns table(slug text,pet text,mail text,provider text)
language sql stable security definer set search_path='' as $$
 select p.public_slug,p.pet_name,a.email,a.provider
 from public.pet_profiles p cross join lateral tsun_scan.owner_for(p.public_slug) a
 where p.order_id=o and a.order_id=o and p.is_published
 order by p.created_at,p.id limit 20
$$;
create function tsun_hub.recipient(o text,s text) returns text language sql stable security definer set search_path='' as $$
 select recipient from tsun_hub.alerts where oid=o and slug=s
$$;
create function tsun_hub.save(o text,s text,version text,d jsonb,notify text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from tsun_hub.bound(o) where slug=s) then return false; end if;
 update public.pet_profiles set
 owner_name=d->>'owner_name',owner_phone=d->>'owner_phone',backup_owner_name=d->>'backup_owner_name',
 backup_phone=d->>'backup_phone',owner_message=d->>'owner_message',breed=d->>'breed',
 birth_date=d->>'birth_date',gender=d->>'gender',neutered=d->>'neutered',coat_marks=d->>'coat_marks',
 diet=d->>'diet',personality=d->>'personality',clinic=d->>'clinic',clinic_phone=d->>'clinic_phone',
 location=d->>'location',profile_language=d->>'profile_language',
 photo_data=case when d ? 'photo_data' then d->>'photo_data' else photo_data end, updated_at=clock_timestamp()
 where public_slug=s and order_id=o and is_published and updated_at=version::timestamptz;
 if not found then return false; end if;
 if notify is not null then
   insert into tsun_hub.alerts(slug,oid,recipient) values(s,o,notify)
   on conflict(slug) do update set recipient=excluded.recipient,oid=excluded.oid;
 end if;
 return true;
end $$;
revoke execute on all functions in schema tsun_hub from public,anon,authenticated;
grant execute on all functions in schema tsun_hub to merchant_order_store;
grant execute on function tsun_hub.recipient(text,text) to production_queue_writer;
