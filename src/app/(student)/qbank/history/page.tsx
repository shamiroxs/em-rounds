import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/admin/format";
import { PAGE_SIZE, truncate } from "@/lib/qbank";
import { Pager } from "@/components/qbank/ui";

type Row = {
  out_attempt_id: string;
  out_submitted_at: string;
  out_is_correct: boolean;
  out_version_number: number;
  out_stem: string;
  out_topic_title: string;
  out_subject_title: string;
  out_is_current_version: boolean;
  out_total_count: number;
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "correct", label: "Correct" },
  { key: "incorrect", label: "Incorrect" },
] as const;

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireUser();
  const sp = await searchParams;
  const resultRaw = typeof sp.result === "string" ? sp.result : "all";
  const result = FILTERS.some((f) => f.key === resultRaw) ? resultRaw : "all";
  const page = Math.max(1, Math.min(10000, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1));

  const { data, error } = await supabase.rpc("qbank_attempt_history", {
    p_result: result,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const rows = (data ?? []) as Row[];
  const total = rows.length > 0 ? Number(rows[0].out_total_count) : 0;
  const href = (p: number, r = result) => {
    const params = new URLSearchParams();
    if (r !== "all") params.set("result", r);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/qbank/history?${qs}` : "/qbank/history";
  };

  return (
    <div className="qb-wrap">
      <div>
        <Link href="/qbank" className="text-link">← Question Bank</Link>
        <h1 className="page-title" style={{ marginTop: "0.4rem" }}>Attempt history</h1>
        <p className="muted-copy">Every answer you have submitted, newest first.</p>
      </div>

      <nav className="qb-actions" aria-label="Filter attempts">
        {FILTERS.map((f) => (
          <Link key={f.key} href={href(1, f.key)} className={f.key === result ? "primary-button" : "secondary-button"}
            aria-current={f.key === result ? "page" : undefined}>
            {f.label}
          </Link>
        ))}
      </nav>

      {error ? (
        <div className="error-box" role="alert">Your history could not be loaded. Please refresh the page.</div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <h2 className="section-title">{result === "all" ? "No attempts yet" : "No attempts match"}</h2>
          <p>{result === "all" ? "Answer a question and it will appear here." : "Try a different filter."}</p>
          <Link href="/qbank/browse" className="primary-button">Practise questions</Link>
        </div>
      ) : (
        <>
          <ul className="qb-list">
            {rows.map((r) => (
              <li key={r.out_attempt_id} className="qb-item">
                <div style={{ minWidth: 0 }}>
                  <Link href={`/qbank/attempts/${r.out_attempt_id}`} className="qb-snippet">
                    {truncate(r.out_stem, 200)}
                  </Link>
                  <p className="qb-meta">
                    <span className="qb-chip" data-tone={r.out_is_correct ? "strong" : "weak"}>
                      {r.out_is_correct ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />}
                      {r.out_is_correct ? "Correct" : "Incorrect"}
                    </span>
                    <span>{r.out_subject_title} › {r.out_topic_title}</span>
                    <span>{formatDateTime(r.out_submitted_at)}</span>
                    {!r.out_is_current_version && <span className="qb-chip">Older version</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <Pager page={page} total={total} pageSize={PAGE_SIZE} hrefFor={(p) => href(p)} />
        </>
      )}
    </div>
  );
}