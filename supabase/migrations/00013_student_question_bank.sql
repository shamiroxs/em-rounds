-- 00013: Student question bank (QBank).
--
--  * One additive column on question_attempts (submission_id) for safe retries.
--  * Private helpers that define ONE access rule: which questions a student may
--    currently be served (published chain + active entitlement + the single
--    published single-best-answer version).
--  * student_submit_answer: server-only (service_role), like record_question_attempt.
--  * qbank_* read functions: callable by signed-in students, they only ever return
--    the caller's own data or currently-available questions, and NEVER an answer
--    key before submission.
-- Nothing existing is changed or dropped.

-- ---------------------------------------------------------------------------
-- 1. Idempotent submissions
-- ---------------------------------------------------------------------------
alter table public.question_attempts add column if not exists submission_id uuid;
create unique index if not exists question_attempts_user_submission_uidx
  on public.question_attempts (user_id, submission_id);  -- NULLs (old rows) never collide

-- ---------------------------------------------------------------------------
-- 2. Private helpers (not reachable from the API)
-- ---------------------------------------------------------------------------

-- Same rule as public.can_read_course(), but for an explicit user.
create or replace function private.user_has_course_access(p_user uuid, p_course uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_user is not null and exists (
    select 1 from public.entitlements e
    where e.user_id = p_user
      and e.status = 'active'
      and e.starts_at <= now()
      and (
        (e.scope_type = 'platform' and e.expires_at is null)
        or (e.scope_type = 'course' and e.course_id = p_course
            and (e.expires_at is null or e.expires_at > now()))
      )
  )
$$;

-- The questions a user may be served RIGHT NOW: published question, in a published
-- topic/subject/course the user has access to, using the newest PUBLISHED
-- single-best-answer version. Draft and retired versions never appear.
create or replace function private.available_questions(p_user uuid)
returns table (
  question_id uuid,
  version_id uuid,
  version_number integer,
  question_code text,
  stem text,
  difficulty text,
  topic_id uuid,
  subject_id uuid,
  course_id uuid,
  sort_key text
)
language sql
stable
set search_path = ''
as $$
  select
    q.id, v.id, v.version_number, q.question_code, v.stem, v.difficulty,
    t.id, s.id, c.id,
    lpad((c.sort_order + 100000)::text, 7, '0') || c.id::text
    || lpad((s.sort_order + 100000)::text, 7, '0') || s.id::text
    || lpad((t.sort_order + 100000)::text, 7, '0') || t.id::text
    || rpad(coalesce(q.question_code, ''), 40, ' ') || q.id::text
  from public.questions q
  join public.topics t on t.id = q.topic_id and t.status = 'published'
  join public.subjects s on s.id = t.subject_id and s.status = 'published'
  join public.courses c on c.id = s.course_id and c.status = 'published'
  join lateral (
    select pv.id, pv.version_number, pv.stem, pv.difficulty
    from public.question_versions pv
    where pv.question_id = q.id
      and pv.status = 'published'
      and pv.question_type = 'single_best_answer'
    order by pv.version_number desc
    limit 1
  ) v on true
  where q.status = 'published'
    and private.user_has_course_access(p_user, c.id)
$$;

-- Available questions plus the user's own state, with filters applied.
create or replace function private.qbank_filtered(
  p_user uuid, p_subject uuid, p_topic uuid, p_tag uuid, p_difficulty text, p_state text
)
returns table (
  question_id uuid,
  version_id uuid,
  question_code text,
  stem text,
  difficulty text,
  topic_id uuid,
  topic_title text,
  subject_title text,
  attempts integer,
  last_correct boolean,
  bookmarked boolean,
  sort_key text
)
language sql
stable
set search_path = ''
as $$
  with base as (
    select aq.*, t.title as topic_title, s.title as subject_title
    from private.available_questions(p_user) aq
    join public.topics t on t.id = aq.topic_id
    join public.subjects s on s.id = aq.subject_id
    where (p_subject is null or aq.subject_id = p_subject)
      and (p_topic is null or aq.topic_id = p_topic)
      and (p_difficulty is null or aq.difficulty = p_difficulty)
      and (p_tag is null or exists (
        select 1 from public.question_tag_map m
        where m.question_version_id = aq.version_id and m.tag_id = p_tag))
  ),
  st as (
    select b.*,
      (select count(*)::integer
         from public.question_attempts a
         join public.question_versions av on av.id = a.question_version_id
        where a.user_id = p_user and av.question_id = b.question_id) as attempts,
      (select a.is_correct
         from public.question_attempts a
         join public.question_versions av on av.id = a.question_version_id
        where a.user_id = p_user and av.question_id = b.question_id
        order by a.submitted_at desc, a.id desc limit 1) as last_correct,
      exists (select 1 from public.question_bookmarks k
               where k.user_id = p_user and k.question_id = b.question_id) as bookmarked
    from base b
  )
  select x.question_id, x.version_id, x.question_code, x.stem, x.difficulty,
         x.topic_id, x.topic_title, x.subject_title,
         x.attempts, x.last_correct, x.bookmarked, x.sort_key
  from st x
  where p_state = 'all'
     or (p_state = 'unattempted' and x.attempts = 0)
     or (p_state = 'incorrect' and x.last_correct is false)
     or (p_state = 'correct' and x.last_correct is true)
     or (p_state = 'bookmarked' and x.bookmarked)
$$;

-- The result of an attempt, built from stored data (used after submit and on retries).
create or replace function private.qbank_attempt_result(p_attempt_id uuid, p_duplicate boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'attempt_id', a.id,
    'question_version_id', a.question_version_id,
    'is_correct', a.is_correct,
    'selected_option_id',
      (select so.option_id from public.attempt_selected_options so where so.attempt_id = a.id limit 1),
    'correct_option_id',
      (select c.option_id from private.question_correct_options c
        where c.question_version_id = a.question_version_id limit 1),
    'explanation',
      (select f.explanation from private.question_feedback f
        where f.question_version_id = a.question_version_id),
    'duplicate', p_duplicate
  )
  from public.question_attempts a
  where a.id = p_attempt_id
$$;

-- ---------------------------------------------------------------------------
-- 3. Answer submission (server-only)
-- ---------------------------------------------------------------------------
create or replace function public.student_submit_answer(
  p_user_id uuid,
  p_question_version_id uuid,
  p_option_id uuid,
  p_submission_id uuid,
  p_response_seconds integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.question_attempts%rowtype;
  v_attempt_id uuid;
  v_correct_count integer;
  v_correct_option uuid;
begin
  if p_user_id is null or p_question_version_id is null
     or p_option_id is null or p_submission_id is null then
    raise exception 'validation: Missing information.';
  end if;
  if p_response_seconds is not null and (p_response_seconds < 0 or p_response_seconds > 86400) then
    p_response_seconds := null;
  end if;

  -- Retry of an earlier submission: return the stored result, record nothing new.
  select * into v_existing
  from public.question_attempts a
  where a.user_id = p_user_id and a.submission_id = p_submission_id;
  if found then
    if v_existing.question_version_id <> p_question_version_id then
      raise exception 'validation: This submission was already used for a different question.';
    end if;
    return private.qbank_attempt_result(v_existing.id, true);
  end if;

  -- Only the version currently served to this user may be answered.
  if not exists (
    select 1 from private.available_questions(p_user_id) aq
    where aq.version_id = p_question_version_id
  ) then
    raise exception 'forbidden: This question is not available to you.';
  end if;

  if not exists (
    select 1 from public.question_options o
    where o.id = p_option_id and o.question_version_id = p_question_version_id
  ) then
    raise exception 'validation: That is not an option of this question.';
  end if;

  select count(*) into v_correct_count
  from private.question_correct_options c
  where c.question_version_id = p_question_version_id;
  if v_correct_count <> 1 then
    raise exception 'validation: This question is not ready yet.';
  end if;
  select c.option_id into v_correct_option
  from private.question_correct_options c
  where c.question_version_id = p_question_version_id
  limit 1;

  insert into public.question_attempts
    (user_id, question_version_id, is_correct, response_time_seconds, submission_id)
  values
    (p_user_id, p_question_version_id, p_option_id = v_correct_option, p_response_seconds, p_submission_id)
  on conflict (user_id, submission_id) do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    -- A simultaneous duplicate request won the race: return its stored result.
    select a.id into v_attempt_id
    from public.question_attempts a
    where a.user_id = p_user_id and a.submission_id = p_submission_id;
    return private.qbank_attempt_result(v_attempt_id, true);
  end if;

  insert into public.attempt_selected_options (attempt_id, option_id)
  values (v_attempt_id, p_option_id);

  return private.qbank_attempt_result(v_attempt_id, false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Student read functions (own data only; never an answer key before submission)
-- ---------------------------------------------------------------------------

create or replace function public.qbank_list_questions(
  p_subject_id uuid default null,
  p_topic_id uuid default null,
  p_tag_id uuid default null,
  p_difficulty text default null,
  p_state text default 'all',
  p_limit integer default 15,
  p_offset integer default 0
)
returns table (
  out_question_id uuid,
  out_version_id uuid,
  out_question_code text,
  out_stem text,
  out_difficulty text,
  out_topic_id uuid,
  out_topic_title text,
  out_subject_title text,
  out_attempts integer,
  out_last_correct boolean,
  out_bookmarked boolean,
  out_total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.question_id, f.version_id, f.question_code, f.stem, f.difficulty,
         f.topic_id, f.topic_title, f.subject_title,
         f.attempts, f.last_correct, f.bookmarked,
         count(*) over ()
  from private.qbank_filtered(
         auth.uid(), p_subject_id, p_topic_id, p_tag_id, p_difficulty, coalesce(p_state, 'all')
       ) f
  order by f.sort_key collate "C"
  limit least(greatest(coalesce(p_limit, 15), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Next/previous question in the same filtered, ordered list.
create or replace function public.qbank_adjacent_question(
  p_question_id uuid,
  p_direction text,
  p_subject_id uuid default null,
  p_topic_id uuid default null,
  p_tag_id uuid default null,
  p_difficulty text default null,
  p_state text default 'all'
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select f.question_id
  from private.qbank_filtered(
         auth.uid(), p_subject_id, p_topic_id, p_tag_id, p_difficulty, coalesce(p_state, 'all')
       ) f,
       (select a.sort_key from private.available_questions(auth.uid()) a
         where a.question_id = p_question_id) cur
  where case
          when p_direction = 'next' then f.sort_key collate "C" > cur.sort_key collate "C"
          when p_direction = 'previous' then f.sort_key collate "C" < cur.sort_key collate "C"
          else false
        end
  order by (case when p_direction = 'next' then f.sort_key end) collate "C" asc nulls last,
           (case when p_direction = 'previous' then f.sort_key end) collate "C" desc nulls last
  limit 1
$$;

-- A question as it is shown BEFORE answering. Contains no correct answer and no explanation.
create or replace function public.qbank_get_question(p_question_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'question_id', aq.question_id,
    'version_id', aq.version_id,
    'version_number', aq.version_number,
    'question_code', aq.question_code,
    'stem', aq.stem,
    'difficulty', aq.difficulty,
    'topic_id', aq.topic_id,
    'topic_title', t.title,
    'subject_id', s.id,
    'subject_title', s.title,
    'course_title', c.title,
    'options', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', o.id, 'label', o.option_label, 'text', o.option_text)
        order by o.sort_order, o.option_label), '[]'::jsonb)
      from public.question_options o where o.question_version_id = aq.version_id),
    'tags', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', g.id, 'label', g.label) order by g.label), '[]'::jsonb)
      from public.question_tag_map m
      join public.question_tags g on g.id = m.tag_id
      where m.question_version_id = aq.version_id),
    'bookmarked', exists (
      select 1 from public.question_bookmarks k
      where k.user_id = auth.uid() and k.question_id = aq.question_id),
    'attempts', (
      select count(*) from public.question_attempts a
      join public.question_versions av on av.id = a.question_version_id
      where a.user_id = auth.uid() and av.question_id = aq.question_id),
    'last_correct', (
      select a.is_correct from public.question_attempts a
      join public.question_versions av on av.id = a.question_version_id
      where a.user_id = auth.uid() and av.question_id = aq.question_id
      order by a.submitted_at desc, a.id desc limit 1)
  )
  from private.available_questions(auth.uid()) aq
  join public.topics t on t.id = aq.topic_id
  join public.subjects s on s.id = aq.subject_id
  join public.courses c on c.id = aq.course_id
  where aq.question_id = p_question_id
$$;

-- Overview and per-topic statistics, computed from the caller's real attempts.
--   total_attempts            = every submitted answer
--   unique_questions_answered = distinct questions answered at least once
--   correct_attempts          = submitted answers that were correct
--   currently_correct         = unique questions whose LATEST attempt was correct
create or replace function public.qbank_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select auth.uid() as uid),
  avail as (select aq.* from me, private.available_questions(me.uid) aq),
  my as (
    select a.id as attempt_id, a.is_correct, a.submitted_at, v.question_id, q.topic_id
    from me
    join public.question_attempts a on a.user_id = me.uid
    join public.question_versions v on v.id = a.question_version_id
    join public.questions q on q.id = v.question_id
    join public.topics t on t.id = q.topic_id
    join public.subjects s on s.id = t.subject_id
    where private.user_has_course_access(me.uid, s.course_id)
  ),
  latest as (
    select distinct on (m.question_id) m.question_id, m.topic_id, m.is_correct
    from my m
    order by m.question_id, m.submitted_at desc, m.attempt_id desc
  ),
  pt_avail as (select topic_id, count(*)::integer as n from avail group by topic_id),
  pt_att as (
    select topic_id,
           count(*)::integer as attempts,
           count(distinct question_id)::integer as unique_answered,
           (count(*) filter (where is_correct))::integer as correct_attempts
    from my group by topic_id
  ),
  pt_latest as (
    select topic_id, (count(*) filter (where is_correct))::integer as correct_latest
    from latest group by topic_id
  ),
  topic_ids as (select topic_id from pt_avail union select topic_id from pt_att)
  select jsonb_build_object(
    'available_questions', (select count(*) from avail),
    'bookmarked_questions', (
      select count(*) from me
      join public.question_bookmarks b on b.user_id = me.uid
      join avail on avail.question_id = b.question_id),
    'total_attempts', (select count(*) from my),
    'unique_questions_answered', (select count(*) from latest),
    'correct_attempts', (select count(*) from my where is_correct),
    'currently_correct', (select count(*) from latest where is_correct),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object(
          'topic_id', ti.topic_id,
          'topic_title', t.title,
          'subject_id', s.id,
          'subject_title', s.title,
          'course_id', c.id,
          'course_title', c.title,
          'available', coalesce(pa.n, 0),
          'attempts', coalesce(pt.attempts, 0),
          'unique_answered', coalesce(pt.unique_answered, 0),
          'correct_attempts', coalesce(pt.correct_attempts, 0),
          'currently_correct', coalesce(pl.correct_latest, 0)
        ) order by c.sort_order, c.title, s.sort_order, s.title, t.sort_order, t.title)
      from topic_ids ti
      join public.topics t on t.id = ti.topic_id
      join public.subjects s on s.id = t.subject_id
      join public.courses c on c.id = s.course_id
      left join pt_avail pa on pa.topic_id = ti.topic_id
      left join pt_att pt on pt.topic_id = ti.topic_id
      left join pt_latest pl on pl.topic_id = ti.topic_id
    ), '[]'::jsonb)
  )
$$;

-- The caller's attempts, newest first (any version, including retired ones).
create or replace function public.qbank_attempt_history(
  p_result text default 'all',
  p_limit integer default 15,
  p_offset integer default 0
)
returns table (
  out_attempt_id uuid,
  out_submitted_at timestamptz,
  out_is_correct boolean,
  out_question_id uuid,
  out_version_number integer,
  out_stem text,
  out_topic_title text,
  out_subject_title text,
  out_is_current_version boolean,
  out_total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with avail as (select aq.version_id from private.available_questions(auth.uid()) aq)
  select a.id, a.submitted_at, a.is_correct, v.question_id, v.version_number, v.stem,
         t.title, s.title,
         exists (select 1 from avail where avail.version_id = v.id),
         count(*) over ()
  from public.question_attempts a
  join public.question_versions v on v.id = a.question_version_id
  join public.questions q on q.id = v.question_id
  join public.topics t on t.id = q.topic_id
  join public.subjects s on s.id = t.subject_id
  where a.user_id = auth.uid()
    and private.user_has_course_access(auth.uid(), s.course_id)
    and (coalesce(p_result, 'all') = 'all'
         or (p_result = 'correct' and a.is_correct)
         or (p_result = 'incorrect' and not a.is_correct))
  order by a.submitted_at desc, a.id desc
  limit least(greatest(coalesce(p_limit, 15), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Full review of ONE of the caller's own attempts, exactly as the version they answered.
create or replace function public.qbank_attempt_review(p_attempt_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'attempt_id', a.id,
    'submitted_at', a.submitted_at,
    'is_correct', a.is_correct,
    'response_time_seconds', a.response_time_seconds,
    'question_id', v.question_id,
    'version_id', v.id,
    'version_number', v.version_number,
    'question_code', q.question_code,
    'stem', v.stem,
    'difficulty', v.difficulty,
    'topic_title', t.title,
    'subject_title', s.title,
    'is_current_version', exists (
      select 1 from private.available_questions(auth.uid()) aq where aq.version_id = v.id),
    'question_available', exists (
      select 1 from private.available_questions(auth.uid()) aq where aq.question_id = v.question_id),
    'options', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', o.id, 'label', o.option_label, 'text', o.option_text)
        order by o.sort_order, o.option_label), '[]'::jsonb)
      from public.question_options o where o.question_version_id = v.id),
    'selected_option_id',
      (select so.option_id from public.attempt_selected_options so where so.attempt_id = a.id limit 1),
    'correct_option_id',
      (select c.option_id from private.question_correct_options c where c.question_version_id = v.id limit 1),
    'explanation',
      (select f.explanation from private.question_feedback f where f.question_version_id = v.id)
  )
  from public.question_attempts a
  join public.question_versions v on v.id = a.question_version_id
  join public.questions q on q.id = v.question_id
  join public.topics t on t.id = q.topic_id
  join public.subjects s on s.id = t.subject_id
  where a.id = p_attempt_id
    and a.user_id = auth.uid()
    and private.user_has_course_access(auth.uid(), s.course_id)
$$;

-- Add or remove a bookmark. Adding is allowed only for questions the user may be served.
create or replace function public.qbank_set_bookmark(p_question_id uuid, p_bookmarked boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'forbidden: Please sign in.';
  end if;
  if coalesce(p_bookmarked, false) then
    if not exists (
      select 1 from private.available_questions(v_user) aq where aq.question_id = p_question_id
    ) then
      raise exception 'forbidden: This question is not available to you.';
    end if;
    insert into public.question_bookmarks (user_id, question_id)
    values (v_user, p_question_id)
    on conflict do nothing;
    return true;
  end if;
  delete from public.question_bookmarks where user_id = v_user and question_id = p_question_id;
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Permissions
-- ---------------------------------------------------------------------------
revoke all on function private.user_has_course_access(uuid, uuid) from public, anon, authenticated;
revoke all on function private.available_questions(uuid) from public, anon, authenticated;
revoke all on function private.qbank_filtered(uuid, uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function private.qbank_attempt_result(uuid, boolean) from public, anon, authenticated;

revoke all on function public.student_submit_answer(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.student_submit_answer(uuid, uuid, uuid, uuid, integer) to service_role;

revoke all on function public.qbank_list_questions(uuid, uuid, uuid, text, text, integer, integer) from public, anon;
revoke all on function public.qbank_adjacent_question(uuid, text, uuid, uuid, uuid, text, text) from public, anon;
revoke all on function public.qbank_get_question(uuid) from public, anon;
revoke all on function public.qbank_overview() from public, anon;
revoke all on function public.qbank_attempt_history(text, integer, integer) from public, anon;
revoke all on function public.qbank_attempt_review(uuid) from public, anon;
revoke all on function public.qbank_set_bookmark(uuid, boolean) from public, anon;
grant execute on function public.qbank_list_questions(uuid, uuid, uuid, text, text, integer, integer) to authenticated;
grant execute on function public.qbank_adjacent_question(uuid, text, uuid, uuid, uuid, text, text) to authenticated;
grant execute on function public.qbank_get_question(uuid) to authenticated;
grant execute on function public.qbank_overview() to authenticated;
grant execute on function public.qbank_attempt_history(text, integer, integer) to authenticated;
grant execute on function public.qbank_attempt_review(uuid) to authenticated;
grant execute on function public.qbank_set_bookmark(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';