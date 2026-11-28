import Link from "next/link";
import { Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  DIFFICULTIES,
  PAGE_SIZE,
  STATES,
  filterQuery,
  parseFilters,
  rpcArgs,
  truncate,
  type Overview,
} from "@/lib/qbank";
import { BookmarkButton } from "@/components/qbank/bookmark-button";
import { Pager } from "@/components/qbank/ui";

type Row = {
  out_question_id: string;
  out_question_code: string | null;
  out_stem: string;
  out_difficulty: string;
  out_topic_title: string;
  out_subject_title: string;
  out_attempts: number;
  out_last_correct: boolean | null;
  out_bookmarked: boolean;
  out_total_count: number;
};

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireUser();
  const filters = parseFilters(await searchParams);

  const [listRes, overviewRes, tagsRes] = await Promise.all([
    supabase.rpc("qbank_list_questions", {
      ...rpcArgs(filters),
      p_limit: PAGE_SIZE,
      p_offset: (filters.page - 1) * PAGE_SIZE,
    }),
    supabase.rpc("qbank_overview"),
    supabase.from("question_tags").select("id, label").order("label").limit(200),
  ]);

  const overview = (overviewRes.data ?? null) as Overview | null;
  const topics = (overview?.topics ?? []).filter((t) => t.available > 0);
  const subjects = [...new Map(topics.map((t) => [t.subject_id, t])).values()];
  const tags = (tagsRes.data ?? []) as { id: string; label: string }[];
  const rows = (listRes.data ?? []) as Row[];
  const total = rows.length > 0 ? Number(rows[0].out_total_count) : 0;
  const baseQuery = filterQuery(filters);
  const hasFilters = baseQuery !== "";

  return (
    <div className="qb-wrap">
      <div>
        <Link href="/qbank" className="text-link">← Question Bank</Link>
        <h1 className="page-title" style={{ marginTop: "0.4rem" }}>Practise questions</h1>
      </div>

      <form method="get" className="qb-filters" role="search" aria-label="Filter questions">
        <div>
          <label className="field-label" htmlFor="scope">Subject or topic</label>
          <select id="scope" name="scope" className="field-input" defaultValue={filters.scope}>
            <option value="">All subjects and topics</option>
            {subjects.map((s) => (
              <optgroup key={s.subject_id} label={`${s.course_title} › ${s.subject_title}`}>
                <option value={`s:${s.subject_id}`}>All of {s.subject_title}</option>
                {topics.filter((t) => t.subject_id === s.subject_id).map((t) => (
                  <option key={t.topic_id} value={`t:${t.topic_id}`}>{t.topic_title} ({t.available})</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="difficulty">Difficulty</label>
          <select id="difficulty" name="difficulty" className="field-input" defaultValue={filters.difficulty}>
            <option value="">Any</option>
            {DIFFICULTIES.map((d) => (<option key={d} value={d} style={{ textTransform: "capitalize" }}>{d}</option>))}
          </select>
        </div>
        {tags.length > 0 && (
          <div>
            <label className="field-label" htmlFor="tag">Tag</label>
            <select id="tag" name="tag" className="field-input" defaultValue={filters.tag}>
              <option value="">Any</option>
              {tags.map((t) => (<option key={t.id} value={t.id}>{t.label}</option>))}
            </select>
          </div>
        )}
        <div>
          <label className="field-label" htmlFor="state">Show</label>
          <select id="state" name="state" className="field-input" defaultValue={filters.state}>
            {STATES.map((s) => (<option key={s.key} value={s.key}>{s.label}</option>))}
          </select>
        </div>
        <div className="qb-actions">
          <button type="submit" className="primary-button"><Search size={16} aria-hidden style={{ marginRight: "0.4rem" }} />Apply</button>
          {hasFilters && <Link href="/qbank/browse" className="secondary-button">Reset</Link>}
        </div>
      </form>

      {listRes.error ? (
        <div className="error-box" role="alert">Questions could not be loaded. Please refresh the page.</div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <h2 className="section-title">
            {hasFilters ? "No questions match these filters" : "No questions available yet"}
          </h2>
          <p>
            {hasFilters
              ? "Try a different topic or reset the filters."
              : "Questions appear once your courses include published practice questions."}
          </p>
          {hasFilters && <Link href="/qbank/browse" className="primary-button">Reset filters</Link>}
        </div>
      ) : (
        <>
          <p className="muted-copy" style={{ margin: 0, fontSize: "0.88rem" }} aria-live="polite">
            {total} question{total === 1 ? "" : "s"}
          </p>
          <ul className="qb-list">
            {rows.map((r) => (
              <li key={r.out_question_id} className="qb-item">
                <div style={{ minWidth: 0 }}>
                  <Link
                    href={`/qbank/question/${r.out_question_id}${baseQuery}`}
                    className="qb-snippet"
                  >
                    {truncate(r.out_stem, 220)}
                  </Link>
                  <p className="qb-meta">
                    <span>{r.out_subject_title} › {r.out_topic_title}</span>
                    <span className="qb-chip" style={{ textTransform: "capitalize" }}>{r.out_difficulty}</span>
                    {r.out_attempts === 0 ? (
                      <span>Not attempted</span>
                    ) : (
                      <span className="qb-chip" data-tone={r.out_last_correct ? "strong" : "weak"}>
                        Last: {r.out_last_correct ? "correct" : "incorrect"} · {r.out_attempts} attempt{r.out_attempts === 1 ? "" : "s"}
                      </span>
                    )}
                  </p>
                </div>
                <BookmarkButton questionId={r.out_question_id} initial={r.out_bookmarked} />
              </li>
            ))}
          </ul>
          <Pager
            page={filters.page}
            total={total}
            pageSize={PAGE_SIZE}
            hrefFor={(p) => `/qbank/browse${filterQuery(filters, p)}`}
          />
        </>
      )}
    </div>
  );
}