import Link from "next/link";
import { Plus } from "lucide-react";
import type { StaffContext } from "@/lib/admin/access";
import { EmptyState, StatusBadge } from "@/components/admin/ui";
import { TYPE_LABEL, type ResourceType } from "@/lib/free-resources";
import { ResourceReorderButtons } from "@/components/admin/free-resources/resource-controls";

type Row = { id: string; title: string; resource_type: string; status: string; sort_order: number };

// Server component: lists the resources attached directly to a course (subjectId
// = null) or to one subject. Shown on the admin course page and subject page.
export async function ResourceSection({
  staff,
  courseId,
  subjectId,
  accessMode,
  courseArchived,
}: {
  staff: StaffContext;
  courseId: string;
  subjectId: string | null;
  accessMode: string;
  courseArchived: boolean;
}) {
  const isFree = accessMode === "free";
  let query = staff.supabase
    .from("free_resources")
    .select("id, title, resource_type, status, sort_order")
    .eq("course_id", courseId)
    .order("sort_order")
    .order("title")
    .order("id");
  query = subjectId ? query.eq("subject_id", subjectId) : query.is("subject_id", null);
  const { data, error } = await query;
  const rows = (data ?? []) as Row[];
  const canPublish = staff.can("content.publish");
  const addHref = `/admin/courses/${courseId}/resources/new${subjectId ? `?subject=${subjectId}` : ""}`;

  return (
    <section className="surface-card" aria-labelledby={`res-heading-${subjectId ?? "course"}`}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.8rem", marginBottom: "0.8rem" }}>
        <h2 id={`res-heading-${subjectId ?? "course"}`} className="section-title admin-section-title" style={{ margin: 0 }}>
          Free resources
        </h2>
        {isFree && !courseArchived && (
          <Link href={addHref} className="primary-button">
            <Plus size={18} aria-hidden style={{ marginRight: "0.4rem" }} /> Add resource
          </Link>
        )}
      </div>

      {!isFree ? (
        <p className="muted-copy" role="status">
          This is a paid-access course. Set its access mode to free to add free resources.
        </p>
      ) : error ? (
        <div className="error-box" role="alert">Resources could not be loaded. Refresh the page to try again.</div>
      ) : rows.length === 0 ? (
        <EmptyState title="No resources yet" description="Add a PDF, an image or a link." />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Resource</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                {canPublish && <th scope="col">Move</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td><Link href={`/admin/free-resources/${r.id}`} className="text-link">{r.title}</Link></td>
                  <td>{TYPE_LABEL[r.resource_type as ResourceType] ?? r.resource_type}</td>
                  <td><StatusBadge status={r.status} /></td>
                  {canPublish && (
                    <td>
                      <ResourceReorderButtons id={r.id} title={r.title} isFirst={i === 0} isLast={i === rows.length - 1} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}