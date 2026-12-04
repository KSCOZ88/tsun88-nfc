-- Called only after the payment endpoint verifies the order and its checkout token.
create schema tsun_profile_mail;
revoke all on schema tsun_profile_mail from public, anon, authenticated;
create table tsun_profile_mail.notifications (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  public_slug text not null,
  pet_name text not null,
  profile_url text not null,
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and changes <> '{}'::jsonb),
  created_at timestamptz not null default clock_timestamp(),
  available_at timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  sent_at timestamptz,
  unique (order_id, public_slug)
);
create index profile_mail_pending on tsun_profile_mail.notifications (available_at) where sent_at is null;

create function tsun_profile_mail.record_revision(p_order text, p_provider text, p_slug text, p_link jsonb)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare
  last_url text;
  last_slug text;
  previous public.pet_profiles%rowtype;
  submitted public.pet_profiles%rowtype;
  fields text[] := array['pet_name','owner_name','owner_phone','gender','neutered','breed',
    'birth_date','coat_marks','backup_owner_name','backup_phone','location','owner_message',
    'diet','personality','clinic','clinic_phone'];
  old_values jsonb;
  new_values jsonb;
  differences jsonb;
  event_id uuid;
begin
  select profiles->0->>'url' into strict last_url from public.tsun_order_reviews
    where merchant_order_id = p_order and payment_provider = p_provider for update;
  last_slug := upper(coalesce(substring(split_part(last_url,'?',1) from '-([0-9A-Fa-f]{12})/?$'),
                              substring(last_url from '[?&]p=([0-9A-Fa-f]{12})(?:&|$)')));
  -- The first submission, or a replay of the current version.
  if last_slug = p_slug then return null; end if;
  select * into strict submitted from public.pet_profiles
    where order_id = p_order and public_slug = p_slug and is_published;
  select * into strict previous from public.pet_profiles
    where order_id = p_order and public_slug = last_slug;
  -- Locked profile versions have an immutable creation time. A late retry of
  -- an older upload must not move the merchant's current profile backwards.
  if (submitted.created_at, submitted.id) <= (previous.created_at, previous.id) then return null; end if;
  old_values := to_jsonb(previous) - 'photo_data' - 'edit_token';
  new_values := to_jsonb(submitted) - 'photo_data' - 'edit_token';
  select coalesce(jsonb_object_agg(k, jsonb_build_array(old_values->k, new_values->k)), '{}'::jsonb)
    into differences from unnest(fields) as f(k)
    where coalesce(old_values->>k,'') is distinct from coalesce(new_values->>k,'');
  if coalesce(previous.photo_data,'') is distinct from coalesce(submitted.photo_data,'') then
    differences := differences || jsonb_build_object('photo_data', jsonb_build_array(
      coalesce(previous.photo_data,'') <> '', coalesce(submitted.photo_data,'') <> ''));
  end if;
  update public.tsun_order_reviews set profiles=jsonb_set(profiles,'{0}',p_link)
    where merchant_order_id=p_order;
  if differences <> '{}'::jsonb then
    insert into tsun_profile_mail.notifications(order_id,public_slug,pet_name,profile_url,changes)
      values(p_order,p_slug,submitted.pet_name,p_link->>'url',differences)
      on conflict(order_id,public_slug) do nothing returning id into event_id;
  end if;
  return event_id;
end $fn$;
revoke all on function tsun_profile_mail.record_revision(text,text,text,jsonb) from public, anon, authenticated;
revoke all on tsun_profile_mail.notifications from public, anon, authenticated;
grant usage on schema tsun_profile_mail to production_queue_writer;
grant execute on function tsun_profile_mail.record_revision(text,text,text,jsonb) to production_queue_writer;
grant select, update(available_at, attempts, lease, sent_at) on tsun_profile_mail.notifications to production_queue_writer;
