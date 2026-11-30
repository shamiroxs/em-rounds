-- 00016: Safe deletion of questions that were NEVER published.
-- Server-only (service_role), administrators only. Anything that was ever published
-- (or answered by a student) is kept for students' history and must be archived instead.
create or replace function public.admin_delete_question(p_question_id uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question public.questions%rowtype;
begin
  if public.admin_actor_level(p_actor) <> 'admin' then
    raise exception 'forbidden: Only an administrator can delete questions.';
  end if;

  select * into v_question from public.questions q where q.id = p_question_id for update;
  if not found then
    raise exception 'validation: Question not found.';
  end if;
  if v_question.status = 'published' then
    raise exception 'validation: Unpublish this question before deleting it.';
  end if;
  if exists (
    select 1 from public.question_versions v
    where v.question_id = p_question_id and v.status <> 'draft'
  ) then
    raise exception 'validation: This question has been published before, so it is kept for students'' history. Archive it instead.';
  end if;
  if exists (
    select 1 from public.question_attempts a
    join public.question_versions v on v.id = a.question_version_id
    where v.question_id = p_question_id
  ) then
    raise exception 'validation: Students have answered this question, so it cannot be deleted. Archive it instead.';
  end if;

  -- Private answer material first (it references the versions and options).
  delete from private.question_correct_options
   where question_version_id in (select id from public.question_versions where question_id = p_question_id);
  delete from private.question_answer_keys
   where question_version_id in (select id from public.question_versions where question_id = p_question_id);
  delete from private.question_feedback
   where question_version_id in (select id from public.question_versions where question_id = p_question_id);

  -- Versions (their options, tags, topics, media and references are removed with them),
  -- then the question itself (bookmarks are removed with it).
  delete from public.question_versions where question_id = p_question_id;
  delete from public.questions where id = p_question_id;
end;
$$;

revoke all on function public.admin_delete_question(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_question(uuid, uuid) to service_role;

notify pgrst, 'reload schema';