create schema if not exists storefront_feedback;
revoke all on schema storefront_feedback from public;
create table storefront_feedback.likes (
  visitor text primary key,
  active boolean not null,
  changed_at timestamptz not null default now()
);
create table storefront_feedback.activity (
  id bigint generated always as identity primary key,
  visitor text not null,
  kind text not null check (kind in ('like','unlike','note')),
  created timestamptz not null default now(),
  request_id uuid,
  name text not null default '',
  message text not null default '',
  photo text not null default '',
  unique (visitor, request_id)
);
create index on storefront_feedback.activity (visitor,id desc);
create index on storefront_feedback.likes (changed_at) where active;
do $$
declare account text;
begin
  foreach account in array array['merchant_order_preview','merchant_order_store'] loop
    if exists(select from pg_roles where rolname=account) then
      execute format('grant usage on schema storefront_feedback to %I',account);
      execute format('grant select,insert,update on storefront_feedback.likes to %I',account);
      execute format('grant select,insert on storefront_feedback.activity to %I',account);
      execute format('grant usage on all sequences in schema storefront_feedback to %I',account);
    end if;
  end loop;
end $$;
