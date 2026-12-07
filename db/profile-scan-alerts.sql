-- Private delivery receipts. Only the server can resolve an owner or claim mail.
create schema if not exists tsun_scan;
revoke all on schema tsun_scan from public, anon, authenticated;

create table tsun_scan.events (
  visit uuid not null,
  slug text not null,
  kind text not null check(kind in ('open','location')),
  created_at timestamptz not null default now(),
  recipient text,
  mail jsonb,
  next_attempt timestamptz not null default now(),
  lease uuid,
  attempts integer not null default 0,
  delivered boolean not null default false,
  primary key(visit,slug,kind)
);
create index scan_events_pet_time on tsun_scan.events(slug,created_at);
create index scan_events_pending on tsun_scan.events(next_attempt) where not delivered;
revoke all on tsun_scan.events from public, anon, authenticated;

create function tsun_scan.owner_for(s text)
returns table(pet text, lang text, email text, provider text, order_id text)
language sql stable security definer set search_path = '' as $$
  select p.pet_name::text, p.profile_language::text,
         coalesce(m.notification_message->'delivery'->>'customerEmail',m.order_details->>'customerEmail'),
         r.payment_provider, p.order_id::text
  from public.pet_profiles p
  left join public.tsun_merchant_orders m on m.merchant_order_id=p.order_id and s=any(m.profile_slugs)
  left join public.tsun_order_reviews r on r.merchant_order_id=p.order_id and exists (
    select from jsonb_array_elements(r.profiles) j where upper(coalesce(
      substring(split_part(j->>'url','?',1) from '-([0-9A-Fa-f]{12})/?$'),
      substring(j->>'url' from '[?&]p=([0-9A-Fa-f]{12})(?:&|$)')
    ))=s
  )
  where p.public_slug=s and p.is_published and (m.merchant_order_id is not null or r.merchant_order_id is not null)
$$;
revoke all on function tsun_scan.owner_for(text) from public, anon, authenticated;

-- Serialize new visits to one tag; a refresh or concurrent retry reuses the receipt.
create function tsun_scan.record(v uuid,s text,k text,address text,message jsonb)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(s,8829));
  if exists(select from tsun_scan.events where visit=v and slug=s and kind=k) then return true; end if;
  if k='open' and (select count(*) from tsun_scan.events where slug=s and kind='open' and created_at>now()-interval '5 minutes')>=30 then return false; end if;
  if k='location' and not exists(select from tsun_scan.events where visit=v and slug=s and kind='open' and created_at>now()-interval '1 day') then return false; end if;
  insert into tsun_scan.events(visit,slug,kind,recipient,mail) values(v,s,k,address,message);
  return true;
end $$;
revoke all on function tsun_scan.record(uuid,text,text,text,jsonb) from public, anon, authenticated;
do $roles$
declare role_name text;
begin
  foreach role_name in array array['production_queue_writer','profile_scan_preview'] loop
    if exists(select from pg_roles where rolname=role_name) then
      execute format('grant usage on schema tsun_scan to %I',role_name);
      execute format('grant select, insert, update, delete on tsun_scan.events to %I',role_name);
      execute format('grant execute on function tsun_scan.record(uuid,text,text,text,jsonb) to %I',role_name);
    end if;
  end loop;
  if exists(select from pg_roles where rolname='production_queue_writer') then
    grant execute on function tsun_scan.owner_for(text) to production_queue_writer;
  end if;
end $roles$;
