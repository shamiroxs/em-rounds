-- 00019: Add "designation" to public.profiles.
alter table public.profiles
  add column if not exists designation text;

alter table public.profiles
  add constraint profiles_designation_allowed
    check (
      designation is null
      or designation in (
        'mbbs_student',
        'intern_house_surgeon',
        'junior_resident',
        'senior_resident',
        'consultant'
      )
    );

grant update (designation) on public.profiles to authenticated;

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
  meta_designation text := btrim(new.raw_user_meta_data ->> 'designation');
  meta_institute text := btrim(new.raw_user_meta_data ->> 'institute');
  phone_ok boolean;
begin
  phone_ok := meta_code ~ '^\+[1-9][0-9]{0,2}$'
    and meta_number ~ '^[0-9]{4,14}$'
    and (length(meta_code) - 1 + length(meta_number)) between 8 and 15;

  insert into public.profiles (
    id, display_name, avatar_url,
    phone_country_code, phone_number, specialty, designation, institute
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    case when phone_ok then meta_code end,
    case when phone_ok then meta_number end,
    case when char_length(meta_specialty) between 2 and 100 then meta_specialty end,
    case when meta_designation in (
      'mbbs_student','intern_house_surgeon','junior_resident','senior_resident','consultant'
    ) then meta_designation end,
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