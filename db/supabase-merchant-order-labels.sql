begin;

create table public.tsun_merchant_order_labels (
  merchant_order_id text primary key,
  label text not null check (label in ('test', 'offline', 'online')),
  offline_status text,
  offline_received_cents integer,
  updated_at timestamptz not null default now(),
  check ((
    (label <> 'offline' and offline_status is null and offline_received_cents is null)
    or (label = 'offline' and offline_status in ('not_made', 'made_unpaid') and offline_received_cents is null)
    or (label = 'offline' and offline_status = 'paid' and offline_received_cents between 1 and 999999999)
  ) is true)
);

alter table public.tsun_merchant_order_labels enable row level security;
revoke all on public.tsun_merchant_order_labels from public, anon, authenticated, service_role;

do $$
declare role_name text;
begin
  foreach role_name in array array['merchant_order_store', 'merchant_order_preview'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('grant select, insert, update on public.tsun_merchant_order_labels to %I', role_name);
      execute format('create policy %I on public.tsun_merchant_order_labels to %I using (true) with check (true)',
        role_name, role_name);
    end if;
  end loop;
end $$;

commit;
