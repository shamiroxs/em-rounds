-- =====================================================
-- 00014: FREE CONTENT LIBRARY
-- Adds course access modes, free resources (PDF / image / URL)
-- and a private storage bucket. Purely additive: no existing
-- table data, policy, function or entitlement rule is changed.
-- =====================================================

-- 1. Course access mode. Every existing course stays 'paid'.
alter table public.courses
  add column access_mode text not null default 'paid'
  check (access_mode in ('paid','free'));

-- Only administrators may create a free course or change a course's access mode.
-- (auth.uid() is null for the service role / SQL editor, which are trusted.)
create or replace function public.guard_course_access_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.access_mode <> 'paid' and not public.is_admin() then
      raise exception 'Only an administrator can create a free-access course';
    end if;
  elsif new.access_mode is distinct from old.access_mode and not public.is_admin() then
    raise exception 'Only an administrator can change a course access mode';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_course_access_mode() from public, anon, authenticated;

create trigger courses_guard_access_mode
before insert or update of access_mode on public.courses
for each row execute function public.guard_course_access_mode();

create index courses_free_published_idx on public.courses (sort_order)
where access_mode = 'free' and status = 'published';

-- 2. Lets a resource point at (subject, course) together, so a resource can
--    never be attached to a subject that belongs to a different course.
alter table public.subjects
  add constraint subjects_id_course_id_key unique (id, course_id);

-- 3. Free resources.
create table public.free_resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  subject_id uuid,
  title text not null check (char_length(title) between 3 and 150),
  description text check (description is null or char_length(description) <= 2000),
  resource_type text not null check (resource_type in ('pdf','image','url')),
  storage_path text,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes > 0),
  external_url text check (
    external_url is null
    or (char_length(external_url) <= 2048 and external_url ~* '^https://[^[:space:]]+$')
  ),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint free_resources_subject_fk
    foreign key (subject_id, course_id)
    references public.subjects(id, course_id) on delete restrict,

  constraint free_resources_shape check (
    (resource_type = 'url'
      and external_url is not null and storage_path is null
      and mime_type is null and file_size_bytes is null)
    or (resource_type = 'pdf'
      and storage_path is not null and external_url is null
      and mime_type = 'application/pdf')
    or (resource_type = 'image'
      and storage_path is not null and external_url is null
      and mime_type in ('image/png','image/jpeg','image/webp'))
  ),

  -- Only server-generated paths are accepted: courses/<course uuid>/<uuid>.<ext>
  constraint free_resources_storage_path_format check (
    storage_path is null
    or storage_path ~ '^courses/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|png|jpg|webp)$'
  ),
  constraint free_resources_storage_path_key unique (storage_path)
);

create index free_resources_course_idx
  on public.free_resources (course_id, subject_id, status, sort_order);
create index free_resources_subject_idx
  on public.free_resources (subject_id) where subject_id is not null;

create trigger free_resources_set_updated_at before update on public.free_resources
for each row execute function public.set_updated_at();

-- A resource can only be created inside a free-access course.
create or replace function public.guard_free_resource_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.courses c
    where c.id = new.course_id and c.access_mode = 'free'
  ) then
    raise exception 'Free resources can only be added to a free-access course';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_free_resource_insert() from public, anon, authenticated;

create trigger free_resources_guard_insert
before insert on public.free_resources
for each row execute function public.guard_free_resource_insert();

-- Course, type and file can never change after creation (replace = delete + re-upload).
create or replace function public.guard_free_resource_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.course_id <> old.course_id
     or new.resource_type <> old.resource_type
     or new.storage_path is distinct from old.storage_path
     or new.mime_type is distinct from old.mime_type then
    raise exception 'A resource course, type and file cannot be changed';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_free_resource_identity() from public, anon, authenticated;

create trigger free_resources_guard_identity
before update on public.free_resources
for each row execute function public.guard_free_resource_identity();

-- 4. Row Level Security.
alter table public.free_resources enable row level security;

-- Visitors (signed out or signed in): published resources of a PUBLISHED, FREE course
-- (and of a published subject, when attached to one). Nothing else.
create policy free_resources_public_read on public.free_resources
for select to anon, authenticated
using (
  status = 'published'
  and exists (
    select 1 from public.courses c
    where c.id = course_id and c.status = 'published' and c.access_mode = 'free'
  )
  and (
    subject_id is null
    or exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.status = 'published'
    )
  )
);

-- Staff can read everything; editors can change drafts only; admins can do everything
-- (same rule used by courses / subjects / topics / lectures in migration 00011).
create policy free_resources_staff_read on public.free_resources
for select to authenticated
using (public.is_admin() or public.has_role('content_editor'));

create policy free_resources_staff_manage on public.free_resources
for all to authenticated
using (
  public.is_admin()
  or (public.has_role('content_editor') and status = 'draft')
)
with check (
  public.is_admin()
  or (public.has_role('content_editor') and status = 'draft')
);

-- 5. Privileges. New tables get broad default grants on Supabase, so remove them first.
--    storage_path and created_by are NOT readable through the public API.
revoke all on public.free_resources from anon, authenticated;
grant select (id, course_id, subject_id, title, description, resource_type,
  mime_type, file_size_bytes, external_url, status, sort_order, created_at, updated_at)
  on public.free_resources to anon, authenticated;
grant insert, update, delete on public.free_resources to authenticated;

-- 6. Signed-out visitors may see ONLY published free courses/subjects (limited columns).
create policy courses_public_free_read on public.courses
for select to anon
using (status = 'published' and access_mode = 'free');

grant select (id, slug, title, description, status, access_mode, sort_order)
  on public.courses to anon;

create policy subjects_public_free_read on public.subjects
for select to anon
using (
  status = 'published'
  and exists (
    select 1 from public.courses c
    where c.id = course_id and c.status = 'published' and c.access_mode = 'free'
  )
);

grant select (id, course_id, slug, title, description, sort_order, status)
  on public.subjects to anon;

-- 7. Private storage bucket. No storage.objects policies are created on purpose:
--    browsers cannot read or write this bucket directly. Only the server (service
--    role) creates short-lived signed upload / download URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'free-resources', 'free-resources', false, 31457280,
  array['application/pdf','image/png','image/jpeg','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- =====================================================
-- END OF MIGRATION
-- =====================================================