-- =====================================================
-- 00016: IMAGE GALLERIES FOR FREE RESOURCES
-- An 'image' resource can hold up to 15 images (one title, many slides).
-- Additive: existing single-image resources are copied into the new table.
-- =====================================================

-- 1. An image resource no longer needs its own file: its files live in free_resource_images.
--    (Old single-image rows that still carry a file remain valid.)
alter table public.free_resources drop constraint free_resources_shape;
alter table public.free_resources add constraint free_resources_shape check (
  (resource_type = 'url'
    and external_url is not null and storage_path is null
    and mime_type is null and file_size_bytes is null)
  or (resource_type = 'pdf'
    and storage_path is not null and external_url is null
    and mime_type = 'application/pdf')
  or (resource_type = 'image'
    and external_url is null
    and (
      (storage_path is null and mime_type is null and file_size_bytes is null)
      or (storage_path is not null and mime_type in ('image/png','image/jpeg','image/webp'))
    ))
);

-- 2. The images of a gallery.
create table public.free_resource_images (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.free_resources(id) on delete cascade,
  storage_path text not null unique check (
    storage_path ~ '^courses/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
  ),
  mime_type text not null check (mime_type in ('image/png','image/jpeg','image/webp')),
  file_size_bytes bigint not null check (file_size_bytes > 0),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  created_at timestamptz not null default now()
);

create index free_resource_images_resource_idx
  on public.free_resource_images (resource_id, sort_order);

-- Max 15 images per resource, only on image resources, only files stored under the
-- resource's own course folder. The parent row is locked so two uploads at once cannot
-- sneak past the limit.
create or replace function public.guard_free_resource_image_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_course uuid;
  parent_type text;
  image_count integer;
begin
  select r.course_id, r.resource_type into parent_course, parent_type
  from public.free_resources r
  where r.id = new.resource_id
  for update;

  if parent_type is null or parent_type <> 'image' then
    raise exception 'Images can only be added to an image resource';
  end if;
  if new.storage_path not like 'courses/' || parent_course::text || '/%' then
    raise exception 'That image file does not belong to this course';
  end if;
  select count(*) into image_count
  from public.free_resource_images i
  where i.resource_id = new.resource_id;
  if image_count >= 15 then
    raise exception 'An image resource can contain at most 15 images';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_free_resource_image_insert() from public, anon, authenticated;

create trigger free_resource_images_guard_insert
before insert on public.free_resource_images
for each row execute function public.guard_free_resource_image_insert();

-- The file and the resource of an image never change (replace = remove + add).
create or replace function public.guard_free_resource_image_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.resource_id <> old.resource_id
     or new.storage_path <> old.storage_path
     or new.mime_type <> old.mime_type then
    raise exception 'An image file and its resource cannot be changed';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_free_resource_image_identity() from public, anon, authenticated;

create trigger free_resource_images_guard_identity
before update on public.free_resource_images
for each row execute function public.guard_free_resource_image_identity();

-- 3. Copy existing single-image resources into the gallery table (their file stays as is).
insert into public.free_resource_images (resource_id, storage_path, mime_type, file_size_bytes, sort_order)
select id, storage_path, mime_type, coalesce(file_size_bytes, 1), 10
from public.free_resources
where resource_type = 'image' and storage_path is not null
on conflict (storage_path) do nothing;

-- 4. Row Level Security. Signed-in students see the images of a resource they can already
--    see (the sub-select is itself filtered by free_resources' own policies).
alter table public.free_resource_images enable row level security;

create policy free_resource_images_student_read on public.free_resource_images
for select to authenticated
using (
  exists (
    select 1 from public.free_resources r
    where r.id = resource_id and r.status = 'published'
  )
);

create policy free_resource_images_staff_read on public.free_resource_images
for select to authenticated
using (public.is_admin() or public.has_role('content_editor'));

-- Admins: everything. Editors: only while the parent resource is a draft.
create policy free_resource_images_staff_manage on public.free_resource_images
for all to authenticated
using (
  public.is_admin()
  or (
    public.has_role('content_editor')
    and exists (select 1 from public.free_resources r where r.id = resource_id and r.status = 'draft')
  )
)
with check (
  public.is_admin()
  or (
    public.has_role('content_editor')
    and exists (select 1 from public.free_resources r where r.id = resource_id and r.status = 'draft')
  )
);

-- 5. Privileges. storage_path is never readable through the public API.
revoke all on public.free_resource_images from anon, authenticated;
grant select (id, resource_id, mime_type, file_size_bytes, sort_order, created_at)
  on public.free_resource_images to authenticated;
grant insert, update, delete on public.free_resource_images to authenticated;

-- =====================================================
-- END OF MIGRATION
-- =====================================================