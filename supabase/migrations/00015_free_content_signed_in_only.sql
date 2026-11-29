-- 00015: Free content is for signed-in users only.
drop policy if exists free_resources_public_read on public.free_resources;
drop policy if exists courses_public_free_read on public.courses;
drop policy if exists subjects_public_free_read on public.subjects;

revoke select on public.free_resources from anon;
revoke select (id, slug, title, description, status, access_mode, sort_order) on public.courses from anon;
revoke select (id, course_id, slug, title, description, sort_order, status) on public.subjects from anon;

create policy free_resources_student_read on public.free_resources
for select to authenticated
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