alter table public.tsun_merchant_order_labels
  drop constraint tsun_merchant_order_labels_check,
  add constraint tsun_merchant_order_labels_check check ((
    (label <> 'offline' and offline_status is null and offline_received_cents is null)
    or (label = 'offline' and (offline_status is null or offline_status in ('not_made', 'made_unpaid'))
      and offline_received_cents is null)
    or (label = 'offline' and offline_status = 'paid' and offline_received_cents between 1 and 999999999)
  ) is true);
