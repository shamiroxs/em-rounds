-- =====================================================
-- 00017: THUMBNAIL IMAGES for courses, free resources and lectures (videos)
-- Additive. Stores only a storage path; the image lives in the public 'thumbnails' bucket.
-- =====================================================

alter table public.courses add column thumbnail_path text;
alter table public.free_resources add column thumbnail_path text;
alter table public.lectures add column thumbnail_path text;

-- Only server-generated paths for the SAME row are accepted:
--   <kind>/<row id>/<random uuid>.<png|jpg|webp>
alter table public.courses add constraint courses_thumbnail_path_format check (
  thumbnail_path is null
  or (thumbnail_path like 'course/' || id::text || '/%'
      and thumbnail_path ~ '^course/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
);
alter table public.free_resources add constraint free_resources_thumbnail_path_format check (
  thumbnail_path is null
  or (thumbnail_path like 'resource/' || id::text || '/%'
      and thumbnail_path ~ '^resource/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
);
alter table public.lectures add constraint lectures_thumbnail_path_format check (
  thumbnail_path is null
  or (thumbnail_path like 'lecture/' || id::text || '/%'
      and thumbnail_path ~ '^lecture/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
);

-- free_resources uses column-level grants (migration 00014), so the new column must be granted.
-- courses and lectures already have table-level grants, which include new columns.
grant select (thumbnail_path) on public.free_resources to authenticated;

-- Public bucket for thumbnails (not private content). No storage.objects policies are
-- created on purpose: browsers cannot upload or delete anything directly. Uploads happen
-- only with single-use tokens issued by the server after a role check.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;