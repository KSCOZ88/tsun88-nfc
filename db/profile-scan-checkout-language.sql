alter table tsun_scan.verified_legacy_owners add column checkout_language text check(checkout_language in ('en','zh-Hant'));
create or replace function tsun_scan.owner_for(s text)
returns table(pet text, lang text, email text, provider text, order_id text)
language sql stable security definer set search_path = '' as $$
  select p.pet_name::text, coalesce(case when m.order_details->>'language' in ('en','zh-Hant') then m.order_details->>'language' end, l.checkout_language, p.profile_language)::text,
         coalesce(m.notification_message->'delivery'->>'customerEmail',m.order_details->>'customerEmail',l.email),
         r.payment_provider, p.order_id::text
  from public.pet_profiles p
  left join tsun_scan.verified_legacy_owners l on l.slug=p.public_slug and l.order_id=p.order_id
  left join public.tsun_merchant_orders m on m.merchant_order_id=p.order_id and s=any(m.profile_slugs)
  left join public.tsun_order_reviews r on r.merchant_order_id=p.order_id and exists (
    select from jsonb_array_elements(r.profiles) j where upper(coalesce(
      substring(split_part(j->>'url','?',1) from '-([0-9A-Fa-f]{12})/?$'),
      substring(j->>'url' from '[?&]p=([0-9A-Fa-f]{12})(?:&|$)')
    ))=s
  )
  where p.public_slug=s and p.is_published and (m.merchant_order_id is not null or r.merchant_order_id is not null or l.slug is not null)
$$;
