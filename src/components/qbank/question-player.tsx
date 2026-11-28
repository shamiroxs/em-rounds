"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { submitAnswer, type SubmitResult } from "@/app/(student)/qbank/actions";
import { BookmarkButton } from "@/components/qbank/bookmark-button";
import type { QuestionDetail } from "@/lib/qbank";

type Result = Extract<SubmitResult, { ok: true }>["result"];

export function QuestionPlayer({
  question,
  prevHref,
  nextHref,
  backHref,
}: {
  question: QuestionDetail;
  prevHref: string | null;
  nextHref: string | null;
  backHref: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  // One id per "answering round". Re-sending the same id (after a network failure
  // or a double click) can never record the answer twice.
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const [pending, startTransition] = useTransition();
  const startedAt = useRef(0);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  function submit() {
    if (!selected || pending || result) return;
    const seconds = Math.round((Date.now() - startedAt.current) / 1000);
    startTransition(async () => {
      try {
        const response = await submitAnswer({
          questionVersionId: question.version_id,
          optionId: selected,
          submissionId,
          responseSeconds: seconds,
        });
        if (response.ok) setResult(response.result);
        else toast.error(response.error);
      } catch {
        toast.error("Could not reach the server. Your answer was not lost: press Submit again.");
      }
    });
  }

  function tryAgain() {
    setResult(null);
    setSelected(null);
    setSubmissionId(crypto.randomUUID());
    startedAt.current = Date.now();
  }

  const chosen = result?.selectedOptionId ?? selected;

  return (
    <div className="qb-wrap">
      <div className="qb-toolbar">
        <Link href={backHref} className="qb-back">
          <ChevronLeft size={18} aria-hidden /> Questions
        </Link>
        <BookmarkButton questionId={question.question_id} initial={question.bookmarked} withLabel />
      </div>

      <article className="qb-card" aria-labelledby="qb-stem">
        <p className="qb-meta" style={{ marginTop: 0 }}>
          <span>{question.subject_title} › {question.topic_title}</span>
          <span className="qb-chip" style={{ textTransform: "capitalize" }}>{question.difficulty}</span>
          {question.tags.map((t) => (
            <span key={t.id} className="qb-chip">{t.label}</span>
          ))}
          {question.attempts > 0 && (
            <span>
              Last attempt: {question.last_correct ? "correct" : "incorrect"} · {question.attempts} attempt
              {question.attempts === 1 ? "" : "s"}
            </span>
          )}
        </p>

        <p id="qb-stem" className="qb-stem">{question.stem}</p>

        <fieldset className="qb-options" disabled={pending || result !== null}>
          <legend className="qb-sr-only">Choose the single best answer</legend>
          {question.options.map((o) => {
            const state = result
              ? o.id === result.correctOptionId
                ? "correct"
                : o.id === chosen
                  ? "wrong"
                  : "idle"
              : selected === o.id
                ? "selected"
                : "idle";
            return (
              <label key={o.id} className="qb-option" data-state={state}>
                <input
                  type="radio"
                  name="answer"
                  value={o.id}
                  checked={chosen === o.id}
                  onChange={() => setSelected(o.id)}
                />
                <span className="qb-option-label" aria-hidden>{o.label}</span>
                <span className="qb-option-text">{o.text}</span>
                {state === "correct" && <span className="qb-flag">Correct answer</span>}
                {state === "wrong" && <span className="qb-flag">Your answer</span>}
              </label>
            );
          })}
        </fieldset>

        {!result && (
          <div className="qb-actions" style={{ marginTop: "1.2rem" }}>
            <button type="button" className="primary-button" disabled={!selected || pending} onClick={submit}>
              {pending ? "Submitting…" : "Submit answer"}
            </button>
            {nextHref && (
              <Link href={nextHref} className="secondary-button">Skip</Link>
            )}
          </div>
        )}

        {result && (
          <div ref={resultRef} tabIndex={-1} aria-live="polite" style={{ outline: "none", marginTop: "1.2rem", display: "grid", gap: "1rem" }}>
            <p className="qb-result" data-ok={result.isCorrect}>
              {result.isCorrect ? <CheckCircle2 size={22} aria-hidden /> : <XCircle size={22} aria-hidden />}
              {result.isCorrect ? "Correct" : "Incorrect"}
            </p>

            <section aria-labelledby="qb-explain-title">
              <h2 id="qb-explain-title" className="section-title" style={{ fontSize: "1.05rem" }}>Explanation</h2>
              {result.explanation?.trim() ? (
                <p className="qb-explain">{result.explanation}</p>
              ) : (
                <p className="muted-copy">No explanation has been added for this question yet.</p>
              )}
            </section>

            <div className="qb-actions">
              {nextHref ? (
                <Link href={nextHref} className="primary-button">
                  Next question <ChevronRight size={18} aria-hidden style={{ marginLeft: "0.3rem" }} />
                </Link>
              ) : (
                <Link href={backHref} className="primary-button">Back to questions</Link>
              )}
              <button type="button" className="secondary-button" onClick={tryAgain}>
                <RotateCcw size={16} aria-hidden style={{ marginRight: "0.4rem" }} /> Try again
              </button>
              {prevHref && <Link href={prevHref} className="secondary-button">Previous</Link>}
            </div>
            {!nextHref && <p className="muted-copy" style={{ margin: 0 }}>You have reached the end of this list.</p>}
          </div>
        )}
      </article>
    </div>
  );
}