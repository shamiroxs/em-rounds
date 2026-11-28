import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { UUID_RE } from "@/lib/learning";
import { formatDateTime } from "@/lib/admin/format";
import type { AttemptReview } from "@/lib/qbank";

export default async function AttemptReviewPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  if (!UUID_RE.test(attemptId)) notFound();

  const { supabase } = await requireUser();
  // Only the student's OWN attempt is returned, exactly as the version they answered.
  const { data, error } = await supabase.rpc("qbank_attempt_review", { p_attempt_id: attemptId });
  if (error) {
    return <div className="error-box" role="alert">This attempt could not be loaded. Please try again.</div>;
  }
  const a = data as AttemptReview | null;
  if (!a) notFound();

  return (
    <div className="qb-wrap">
      <Link href="/qbank/history" className="text-link">← Attempt history</Link>

      {!a.is_current_version && (
        <div className="error-box" role="note">
          This is the version you answered (version {a.version_number}). The question has since been
          updated or replaced, so your result is shown against the original wording.
        </div>
      )}

      <article className="qb-card" aria-labelledby="qb-stem">
        <p className="qb-meta" style={{ marginTop: 0 }}>
          <span>{a.subject_title} › {a.topic_title}</span>
          <span className="qb-chip" style={{ textTransform: "capitalize" }}>{a.difficulty}</span>
          <span>{formatDateTime(a.submitted_at)}</span>
          {a.response_time_seconds !== null && <span>{a.response_time_seconds}s</span>}
        </p>
        <p id="qb-stem" className="qb-stem">{a.stem}</p>

        <ul className="qb-options" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {a.options.map((o) => {
            const state =
              o.id === a.correct_option_id ? "correct" : o.id === a.selected_option_id ? "wrong" : "idle";
            return (
              <li key={o.id} className="qb-option" data-state={state}>
                <span className="qb-option-label" aria-hidden>{o.label}</span>
                <span className="qb-option-text">{o.text}</span>
                {state === "correct" && <span className="qb-flag">Correct answer</span>}
                {o.id === a.selected_option_id && state !== "wrong" && <span className="qb-flag">Your answer</span>}
                {state === "wrong" && <span className="qb-flag">Your answer</span>}
              </li>
            );
          })}
        </ul>

        <p className="qb-result" data-ok={a.is_correct} style={{ marginTop: "1.2rem" }}>
          {a.is_correct ? <CheckCircle2 size={22} aria-hidden /> : <XCircle size={22} aria-hidden />}
          {a.is_correct ? "You answered correctly" : "You answered incorrectly"}
        </p>

        <section aria-labelledby="qb-explain-title" style={{ marginTop: "1rem" }}>
          <h2 id="qb-explain-title" className="section-title" style={{ fontSize: "1.05rem" }}>Explanation</h2>
          {a.explanation?.trim() ? (
            <p className="qb-explain">{a.explanation}</p>
          ) : (
            <p className="muted-copy">No explanation was recorded for this version.</p>
          )}
        </section>

        <div className="qb-actions" style={{ marginTop: "1.2rem" }}>
          {a.question_available ? (
            <Link href={`/qbank/question/${a.question_id}`} className="primary-button">
              {a.is_current_version ? "Try this question again" : "Answer the current version"}
            </Link>
          ) : (
            <span className="muted-copy">This question is no longer available to practise.</span>
          )}
          <Link href="/qbank/history" className="secondary-button">Back to history</Link>
        </div>
      </article>
    </div>
  );
}