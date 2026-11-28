import Link from "next/link";

export function StatCard({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="qb-stat">
      <p className="qb-stat-label">{label}</p>
      <p className="qb-stat-value">{value}</p>
      {note && <p className="qb-stat-note">{note}</p>}
    </div>
  );
}

export function AccuracyBar({ pct, label = "Accuracy" }: { pct: number | null; label?: string }) {
  if (pct === null) return <span className="muted-copy">—</span>;
  return (
    <div className="qb-bar-row">
      <div className="qb-bar" role="img" aria-label={`${label} ${pct} percent`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <span>{pct}%</span>
    </div>
  );
}

export function Pager({
  page,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="qb-actions" aria-label="Pagination" style={{ alignItems: "center", marginTop: "1rem" }}>
      {page > 1 && <Link href={hrefFor(page - 1)} className="secondary-button">Previous</Link>}
      <span className="muted-copy" style={{ fontSize: "0.88rem" }}>Page {page} of {pages}</span>
      {page < pages && <Link href={hrefFor(page + 1)} className="secondary-button">Next</Link>}
    </nav>
  );
}