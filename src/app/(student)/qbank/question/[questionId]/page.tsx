import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { UUID_RE } from "@/lib/learning";
import { filterQuery, parseFilters, rpcArgs, type QuestionDetail } from "@/lib/qbank";
import { QuestionPlayer } from "@/components/qbank/question-player";

export default async function QuestionPage({
  params,
  searchParams,
}: {
  params: Promise<{ questionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { questionId } = await params;
  if (!UUID_RE.test(questionId)) notFound();

  const { supabase } = await requireUser();
  const filters = parseFilters(await searchParams);
  const args = rpcArgs(filters);

  // The database returns the question WITHOUT its answer key. A question the student
  // may not be served (draft, retired, no access) comes back empty and shows "not found".
  const [questionRes, nextRes, prevRes] = await Promise.all([
    supabase.rpc("qbank_get_question", { p_question_id: questionId }),
    supabase.rpc("qbank_adjacent_question", { p_question_id: questionId, p_direction: "next", ...args }),
    supabase.rpc("qbank_adjacent_question", { p_question_id: questionId, p_direction: "previous", ...args }),
  ]);

  if (questionRes.error) {
    return <div className="error-box" role="alert">This question could not be loaded. Please try again.</div>;
  }
  const question = questionRes.data as QuestionDetail | null;
  if (!question) notFound();

  const query = filterQuery({ ...filters });
  const hrefFor = (id: unknown) =>
    typeof id === "string" && UUID_RE.test(id) ? `/qbank/question/${id}${query}` : null;

  return (
    <QuestionPlayer
      // A new key per question resets all answer state when navigating between questions.
      key={question.version_id}
      question={question}
      nextHref={hrefFor(nextRes.data)}
      prevHref={hrefFor(prevRes.data)}
      backHref={`/qbank/browse${query}`}
    />
  );
}