begin;
create table public.tsun_finance_people (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 80),
 mode text not null check(mode in ('percent','fixed')), rate integer not null check(rate between 0 and 99999999 and (mode <> 'percent' or rate <= 10000)),
 active boolean not null default true, created_at timestamptz not null default now()
);
create table public.tsun_finance_assignments (
 merchant_order_id text primary key references public.tsun_merchant_orders(merchant_order_id),
 person_id uuid references public.tsun_finance_people(id), mode text check(mode in ('percent','fixed')), rate integer check(rate between 0 and 99999999 and (mode <> 'percent' or rate <= 10000)),
 payment_method text not null default 'other' check(payment_method in ('cash','fps','payme','bank','other')),
 received_on date, note text not null default '' check(length(note)<=500),
 settled_cents bigint not null default 0 check(settled_cents>=0), settled_at timestamptz,
 updated_at timestamptz not null default now(),
 check((person_id is null and mode is null and rate is null) or (person_id is not null and mode is not null and rate is not null))
);
create table public.tsun_finance_settlements (
 id uuid primary key default gen_random_uuid(), merchant_order_id text not null references public.tsun_finance_assignments(merchant_order_id),
 person_id uuid not null references public.tsun_finance_people(id), amount_cents bigint not null check(amount_cents<>0),
 paid_on date not null, note text not null check(length(note)<=500), created_at timestamptz not null default now()
);
create table public.tsun_finance_entries (
 id uuid primary key, kind text not null check(kind in ('expense','other_income')), category text not null check(length(trim(category)) between 1 and 80),
 amount_cents integer not null check(amount_cents between 1 and 999999999), occurred_on date not null,
 payment_method text not null check(payment_method in ('cash','fps','payme','bank','other')),
 note text not null default '' check(length(note)<=500), created_at timestamptz not null default now()
);
do $grant$
declare tbl text; r text;
begin
 foreach tbl in array array['tsun_finance_people','tsun_finance_assignments','tsun_finance_settlements','tsun_finance_entries'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public, anon, authenticated, service_role',tbl);
  foreach r in array array['merchant_order_store','merchant_order_preview'] loop
   if exists(select 1 from pg_roles where rolname=r) then
    execute format('grant select, insert on public.%I to %I',tbl,r);
    execute format('create policy %I on public.%I for select to %I using(true)',r||'_finance_read',tbl,r);
    execute format('create policy %I on public.%I for insert to %I with check(true)',r||'_finance_insert',tbl,r);
    if tbl in ('tsun_finance_people','tsun_finance_assignments') then
     execute format('grant update on public.%I to %I',tbl,r);
     execute format('create policy %I on public.%I for update to %I using(true) with check(true)',r||'_finance_update',tbl,r);
    end if;
   end if;
  end loop;
 end loop;
end $grant$;
commit;
