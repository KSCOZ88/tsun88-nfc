-- Existing orders retain their palette IDs. New two-colour combinations use
-- a readable key, for example mix-blue-green.
create or replace function public.valid_tsun_board_variant(value text)
returns boolean
language sql immutable strict parallel safe
as $$
  select value ~ '^(green|grey|orange|pink|red|white|yellow)[1-7]$'
      or value in (
        'mix-blue-blue', 'mix-blue-green', 'mix-blue-grey',
        'mix-blue-orange', 'mix-blue-pink', 'mix-blue-red',
        'mix-blue-white', 'mix-blue-yellow', 'mix-green-green',
        'mix-grey-grey', 'mix-orange-orange', 'mix-pink-orange',
        'mix-pink-pink', 'mix-red-orange', 'mix-red-red',
        'mix-yellow-yellow'
      )
$$;

alter table public.pet_profiles
  drop constraint pet_profiles_base_variant_check,
  add constraint pet_profiles_base_variant_check
    check (public.valid_tsun_board_variant(base_variant));

create or replace function public.create_locked_pet_profile(p_profile jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  profile_slug text;
  profile_locale text := p_profile->>'profile_language';
  profile_variant text := p_profile->>'base_variant';
begin
  profile_slug := public.create_pet_profile(p_profile)->>'public_slug';
  if profile_locale in ('en', 'zh-Hant') or public.valid_tsun_board_variant(profile_variant) then
    update public.pet_profiles
    set profile_language = case when profile_locale in ('en', 'zh-Hant') then profile_locale end,
        base_variant = case when public.valid_tsun_board_variant(profile_variant) then profile_variant end
    where public_slug = profile_slug;
  end if;
  return jsonb_build_object('public_slug', profile_slug);
end;
$$;
