-- 00018: Profile contact and professional fields.
--
-- Adds phone (country code + national number), specialty and institute to the
-- existing public.profiles table. Columns are nullable because existing users
-- have no values; completeness is enforced by the application before checkout,
-- never by revoking access.
--
-- This migration does NOT modify earlier migrations and does NOT touch roles,
-- entitlements, orders or payment tables.

alter table public.profiles
  add column if not exists phone_country_code text,
  add column if not exists phone_number text,
  add column if not exists specialty text,
  add column if not exists institute text;

-- Format and length rules apply to every write, including direct PostgREST
-- calls that bypass the application's server action.
alter table public.profiles
  add constraint profiles_phone_country_code_format
    check (phone_country_code is null or phone_country_code ~ '^\+[1-9][0-9]{0,2}$'),
  add constraint profiles_phone_number_format
    check (phone_number is null or phone_number ~ '^[0-9]{4,14}$'),
  add constraint profiles_phone_pair_consistent
    check (
      (phone_country_code is null and phone_number is null)
      or (
        phone_country_code is not null
        and phone_number is not null
        and (length(phone_country_code) - 1 + length(phone_number)) between 8 and 15
      )
    ),
  add constraint profiles_specialty_length
    check (specialty is null or (char_length(btrim(specialty)) between 2 and 100)),
  add constraint profiles_institute_length
    check (institute is null or (char_length(btrim(institute)) between 2 and 150));

-- NOT VALID: enforced for new writes without scanning or rejecting old rows.
alter table public.profiles
  add constraint profiles_display_name_length
    check (display_name is null or char_length(display_name) <= 120) not valid;

-- Column-level update grant. Previously authenticated users held a table-level
-- UPDATE grant. Restrict it to the self-service columns so protected columns
-- (id, created_at, and anything added later) cannot be changed by a user.
-- Row-level policies (profiles_update_self) are unchanged.
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url, phone_country_code, phone_number, specialty, institute)
  on public.profiles to authenticated;

-- Registration trigger: copy the new fields from signup metadata, but only
-- when they are valid. Signup metadata is client-supplied, so anything invalid
-- is silently dropped (the user is asked to complete their profile later).
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_role_id smallint;
  meta_code text := btrim(new.raw_user_meta_data ->> 'phone_country_code');
  meta_number text := btrim(new.raw_user_meta_data ->> 'phone_number');
  meta_specialty text := btrim(new.raw_user_meta_data ->> 'specialty');
  meta_institute text := btrim(new.raw_user_meta_data ->> 'institute');
  phone_ok boolean;
begin
  phone_ok := meta_code ~ '^\+[1-9][0-9]{0,2}$'
    and meta_number ~ '^[0-9]{4,14}$'
    and (length(meta_code) - 1 + length(meta_number)) between 8 and 15;

  insert into public.profiles (
    id, display_name, avatar_url,
    phone_country_code, phone_number, specialty, institute
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    case when phone_ok then meta_code end,
    case when phone_ok then meta_number end,
    case when char_length(meta_specialty) between 2 and 100 then meta_specialty end,
    case when char_length(meta_institute) between 2 and 150 then meta_institute end
  )
  on conflict (id) do nothing;

  select id into student_role_id from public.roles where code = 'student';
  insert into public.user_roles (user_id, role_id)
  values (new.id, student_role_id)
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
