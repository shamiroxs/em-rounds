// Shared, pure helpers for the student question bank (no server or browser APIs).

export const PAGE_SIZE = 15;
export const MIN_ATTEMPTS_FOR_FEEDBACK = 5;

export const DIFFICULTIES = ["easy", "moderate", "difficult"] as const;

export const STATES = [
  { key: "all", label: "All questions" },
  { key: "unattempted", label: "Not yet attempted" },
  { key: "incorrect", label: "Last attempt incorrect" },
  { key: "correct", label: "Last attempt correct" },
  { key: "bookmarked", label: "Bookmarked" },
] as const;
export type StateKey = (typeof STATES)[number]["key"];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_RE = new RegExp(`^${UUID}$`, "i");
const SCOPE_RE = new RegExp(`^[st]:${UUID}$`, "i");

export type Filters = {
  /** "s:<subjectId>" or "t:<topicId>", or "" for everything */
  scope: string;
  tag: string;
  difficulty: string;
  state: StateKey;
  page: number;
};

/** Reads and VALIDATES filter values from a URL. Anything unexpected is ignored. */
export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => {
    const v = sp[key];
    return typeof v === "string" ? v : "";
  };
  const scope = SCOPE_RE.test(one("scope")) ? one("scope").toLowerCase() : "";
  const tag = UUID_RE.test(one("tag")) ? one("tag").toLowerCase() : "";
  const difficulty = (DIFFICULTIES as readonly string[]).includes(one("difficulty")) ? one("difficulty") : "";
  const stateRaw = one("state");
  const state = (STATES.find((s) => s.key === stateRaw)?.key ?? "all") as StateKey;
  const page = Math.max(1, Math.min(10000, Number.parseInt(one("page"), 10) || 1));
  return { scope, tag, difficulty, state, page };
}

/** Arguments for the qbank_* database functions. */
export function rpcArgs(f: Filters) {
  return {
    p_subject_id: f.scope.startsWith("s:") ? f.scope.slice(2) : null,
    p_topic_id: f.scope.startsWith("t:") ? f.scope.slice(2) : null,
    p_tag_id: f.tag || null,
    p_difficulty: f.difficulty || null,
    p_state: f.state,
  };
}

/** Builds "?scope=...&state=..." (empty string when everything is default). */
export function filterQuery(f: Partial<Filters>, page?: number): string {
  const p = new URLSearchParams();
  if (f.scope) p.set("scope", f.scope);
  if (f.tag) p.set("tag", f.tag);
  if (f.difficulty) p.set("difficulty", f.difficulty);
  if (f.state && f.state !== "all") p.set("state", f.state);
  if (page && page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

// ---- statistics -------------------------------------------------------------

export type TopicStat = {
  topic_id: string;
  topic_title: string;
  subject_id: string;
  subject_title: string;
  course_id: string;
  course_title: string;
  available: number;
  attempts: number;
  unique_answered: number;
  correct_attempts: number;
  currently_correct: number;
};

export type Overview = {
  available_questions: number;
  bookmarked_questions: number;
  total_attempts: number;
  unique_questions_answered: number;
  correct_attempts: number;
  currently_correct: number;
  topics: TopicStat[];
};

/** Whole-number percentage, or null when there is nothing to divide by. */
export function accuracy(correct: number, total: number): number | null {
  return total > 0 ? Math.round((correct / total) * 100) : null;
}

export type Strength = "too-few" | "strong" | "developing" | "weak";

export function strengthOf(attempts: number, correct: number): Strength {
  if (attempts < MIN_ATTEMPTS_FOR_FEEDBACK) return "too-few";
  const pct = accuracy(correct, attempts) ?? 0;
  if (pct >= 80) return "strong";
  if (pct < 60) return "weak";
  return "developing";
}

export type SubjectGroup = {
  course_title: string;
  subject_id: string;
  subject_title: string;
  available: number;
  attempts: number;
  unique_answered: number;
  correct_attempts: number;
  currently_correct: number;
  topics: TopicStat[];
};

/** Groups topic statistics by subject (keeping the order given by the database). */
export function groupBySubject(topics: TopicStat[]): SubjectGroup[] {
  const groups: SubjectGroup[] = [];
  for (const t of topics) {
    let g = groups.find((x) => x.subject_id === t.subject_id);
    if (!g) {
      g = {
        course_title: t.course_title,
        subject_id: t.subject_id,
        subject_title: t.subject_title,
        available: 0,
        attempts: 0,
        unique_answered: 0,
        correct_attempts: 0,
        currently_correct: 0,
        topics: [],
      };
      groups.push(g);
    }
    g.available += t.available;
    g.attempts += t.attempts;
    g.unique_answered += t.unique_answered;
    g.correct_attempts += t.correct_attempts;
    g.currently_correct += t.currently_correct;
    g.topics.push(t);
  }
  return groups;
}

// ---- data shapes returned by the database functions ---------------------------

export type OptionView = { id: string; label: string; text: string };

/** A question BEFORE answering. By design it contains no answer key and no explanation. */
export type QuestionDetail = {
  question_id: string;
  version_id: string;
  version_number: number;
  question_code: string | null;
  stem: string;
  difficulty: string;
  topic_id: string;
  topic_title: string;
  subject_id: string;
  subject_title: string;
  course_title: string;
  options: OptionView[];
  tags: { id: string; label: string }[];
  bookmarked: boolean;
  attempts: number;
  last_correct: boolean | null;
};

export type AttemptReview = {
  attempt_id: string;
  submitted_at: string;
  is_correct: boolean;
  response_time_seconds: number | null;
  question_id: string;
  version_id: string;
  version_number: number;
  question_code: string | null;
  stem: string;
  difficulty: string;
  topic_title: string;
  subject_title: string;
  is_current_version: boolean;
  question_available: boolean;
  options: OptionView[];
  selected_option_id: string | null;
  correct_option_id: string | null;
  explanation: string | null;
};

export function truncate(text: string, max: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1).trimEnd() + "…" : flat;
}