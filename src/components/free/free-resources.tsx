import Link from "next/link";
import { ExternalLink, FileText, Image as ImageIcon } from "lucide-react";
import type { FreeResource } from "@/lib/free-content";
import { TYPE_LABEL, formatBytes } from "@/lib/free-resources";
import { DownloadButton } from "@/components/free/download-button";
import { Thumb } from "@/components/thumb";
import { HardLink } from "@/components/hard-link";

function Icon({ type }: { type: FreeResource["resource_type"] }) {
  if (type === "pdf") return <FileText size={20} aria-hidden style={{ flexShrink: 0 }} />;
  if (type === "image") return <ImageIcon size={20} aria-hidden style={{ flexShrink: 0 }} />;
  return <ExternalLink size={20} aria-hidden style={{ flexShrink: 0 }} />;
}

// hardNavigation: render ordinary links (a full page load) instead of in-app navigation.
// Google's vignette is triggered by ordinary link navigation, not by in-app routing.
export function FreeResourceRows({
  resources,
  hardNavigation = false,
}: {
  resources: FreeResource[];
  hardNavigation?: boolean;
}) {
  const Row = hardNavigation ? HardLink : Link;
  return (
    <div>
      {resources.map((r) => (
        <div key={r.id} className="lecture-row">
          <Row href={`/learn/resources/${r.id}`} className="free-row-link">
            {r.thumbnail_path ? (
              <Thumb path={r.thumbnail_path} className="row-thumb" />
            ) : (
              <Icon type={r.resource_type} />
            )}
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="lecture-title">{r.title}</span>
              {r.description && (
                <span className="muted-copy" style={{ display: "block", fontSize: "0.85rem" }}>
                  {r.description.length > 120 ? r.description.slice(0, 120) + "…" : r.description}
                </span>
              )}
            </span>
          </Row>
          <span className="badge">
            {TYPE_LABEL[r.resource_type]}
            {r.resource_type !== "url" && formatBytes(r.file_size_bytes) ? ` · ${formatBytes(r.file_size_bytes)}` : ""}
          </span>
          {r.resource_type !== "url" && (
            <DownloadButton resourceId={r.id} label={`Download ${r.title}`} size="2.25rem" />
          )}
        </div>
      ))}
    </div>
  );
}

// Course-level resources, shown as one card. Subject-level resources are rendered
// by the page inside each subject section with <FreeResourceRows />.
export function CourseLevelResources({
  resources,
  hardNavigation = false,
}: {
  resources: FreeResource[];
  hardNavigation?: boolean;
}) {
  if (resources.length === 0) return null;
  return (
    <section className="surface-card" style={{ marginTop: "1.25rem" }} aria-labelledby="free-resources-heading">
      <h2 id="free-resources-heading" className="section-title" style={{ fontSize: "1.15rem" }}>
        Resources
      </h2>
      <div style={{ marginTop: "0.5rem" }}>
        <FreeResourceRows resources={resources} hardNavigation={hardNavigation} />
      </div>
    </section>
  );
}