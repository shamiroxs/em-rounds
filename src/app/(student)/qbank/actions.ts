"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";

// ---------------------------------------------------------------------------
// Answer submission is SERVER-SIDE ONLY:
//   1. the student's identity comes from their verified session, never from the browser,
//   2. the database function re-checks access, the published version and the option,
//   3. correctness is decided in the database from the private answer key,
//   4. the answer and explanation are returned only AFTER the attempt is recorded.
// The service-role client is used here on the server only; it never reaches the browser.
// ---------------------------------------------------------------------------

export type SubmitResult =
  | {
      ok: true;
      result: {
        attemptId: string;
        isCorrect: boolean;
        selectedOptionId: string;
        correctOptionId: string;
        explanation: string | null;
        duplicate: boolean;
      };
    }
  | { ok: false; error: string };

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  return !error && typeof id === "string" && id ? id : null;
}

function friendly(message: string | undefined) {
  if (message?.startsWith("validation: ")) return message.slice("validation: ".length);
  if (message?.startsWith("forbidden: ")) return message.slice("forbidden: ".length);
  return "Something went wrong. Please try again.";
}

export async function submitAnswer(input: {
  questionVersionId: string;
  optionId: string;
  submissionId: string;
  responseSeconds: number | null;
}): Promise<SubmitResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Please sign in again to submit your answer." };

  if (
    !input ||
    typeof input.questionVersionId !== "string" || !UUID_RE.test(input.questionVersionId) ||
    typeof input.optionId !== "string" || !UUID_RE.test(input.optionId) ||
    typeof input.submissionId !== "string" || !UUID_RE.test(input.submissionId)
  ) {
    return { ok: false, error: "That answer could not be read. Please reload the question." };
  }
  const seconds =
    typeof input.responseSeconds === "number" && Number.isFinite(input.responseSeconds)
      ? Math.max(0, Math.min(3600, Math.round(input.responseSeconds)))
      : null;

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "The question bank is temporarily unavailable." };

  const { data, error } = await admin.rpc("student_submit_answer", {
    p_user_id: userId,
    p_question_version_id: input.questionVersionId,
    p_option_id: input.optionId,
    p_submission_id: input.submissionId,
    p_response_seconds: seconds,
  });
  if (error) {
    if (!error.message?.startsWith("validation: ") && !error.message?.startsWith("forbidden: ")) {
      console.error("submitAnswer failed:", error.code, error.message?.slice(0, 200));
    }
    return { ok: false, error: friendly(error.message) };
  }

  const r = data as {
    attempt_id: string;
    is_correct: boolean;
    selected_option_id: string;
    correct_option_id: string;
    explanation: string | null;
    duplicate: boolean;
  } | null;
  if (!r) return { ok: false, error: "Something went wrong. Please try again." };

  revalidatePath("/qbank", "layout");
  return {
    ok: true,
    result: {
      attemptId: r.attempt_id,
      isCorrect: r.is_correct,
      selectedOptionId: r.selected_option_id,
      correctOptionId: r.correct_option_id,
      explanation: r.explanation,
      duplicate: r.duplicate,
    },
  };
}

export async function toggleBookmark(
  questionId: string,
  bookmarked: boolean,
): Promise<{ ok: true; bookmarked: boolean } | { ok: false; error: string }> {
  if (typeof questionId !== "string" || !UUID_RE.test(questionId)) {
    return { ok: false, error: "Invalid question." };
  }
  // The student's OWN session is used, so the database knows exactly who is asking.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qbank_set_bookmark", {
    p_question_id: questionId,
    p_bookmarked: bookmarked === true,
  });
  if (error) {
    if (!error.message?.startsWith("forbidden: ")) {
      console.error("toggleBookmark failed:", error.code, error.message?.slice(0, 200));
    }
    return { ok: false, error: friendly(error.message) };
  }
  revalidatePath("/qbank", "layout");
  return { ok: true, bookmarked: data === true };
}