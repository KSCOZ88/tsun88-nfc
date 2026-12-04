-- Integration check against the installed schema. All fixture rows are rolled back.
begin;
do $check$
declare
  oid text := 'TEST-MAIL-' || gen_random_uuid()::text;
  v text[] := '{}';
  payload jsonb := jsonb_build_object('order_id',oid,'pet_name','Mail test','owner_phone','1111','diet','First');
  link jsonb;
  event uuid;
  diff jsonb;
  n integer;
begin
  for n in 1..5 loop
    if n=2 then payload := payload || '{"owner_phone":"2222","diet":"","photo_data":"sample-a"}'::jsonb; end if;
    if n=4 then payload := payload || '{"owner_phone":"1111","diet":"First","photo_data":""}'::jsonb; end if;
    if n=5 then payload := payload || '{"owner_message":"Changed"}'::jsonb; end if;
    v[n] := public.create_locked_pet_profile(payload)->>'public_slug';
    update public.pet_profiles set created_at=now() + n * interval '1 second' where public_slug=v[n];
    link := jsonb_build_object('name','Mail test','url','https://www.8tsun8.com/p/mail-test-'||v[n]||'?base=green1');
    if n=1 then
      link := jsonb_set(link,'{url}',to_jsonb('https://www.8tsun8.com/lucky88.html?p='||v[n]||'&base=green1'));
      insert into public.tsun_order_reviews values(oid,'airwallex',jsonb_build_array(link),'[]',now());
    end if;
    event := tsun_profile_mail.record_revision(oid,'airwallex',v[n],link);
    if n in (1,3) and event is not null then raise exception 'Unexpected initial or no-op mail'; end if;
    if n in (2,4,5) and event is null then raise exception 'Expected revision %',n; end if;
    if n=2 then
      select changes into diff from tsun_profile_mail.notifications where id=event;
      if diff is distinct from '{"owner_phone":["1111","2222"],"diet":["First",null],"photo_data":[false,true]}'::jsonb then raise exception 'Unexpected field diff'; end if;
    end if;
    if tsun_profile_mail.record_revision(oid,'airwallex',v[n],link) is not null then raise exception 'Repeated mail'; end if;
  end loop;
  if tsun_profile_mail.record_revision(oid,'airwallex',v[2],jsonb_build_object('url','old')) is not null then raise exception 'Stale replay'; end if;
  if (select count(*) from tsun_profile_mail.notifications where order_id=oid)<>3 then raise exception 'Unexpected mail count'; end if;
  if has_function_privilege('anon','tsun_profile_mail.record_revision(text,text,text,jsonb)','EXECUTE')
    or has_schema_privilege('authenticated','tsun_profile_mail','USAGE') then raise exception 'Mail accessible to public client'; end if;
end $check$;
rollback;
