import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/admin/access";
import { formatDateTime } from "@/lib/admin/format";
import { UUID_RE } from "@/lib/learning";
import type { ContentStatus } from "@/lib/admin/validation";
import { TYPE_LABEL, formatBytes, safeHttpsUrl, type ResourceType } from "@/lib/free-resources";
import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { ResourceForm } from "@/components/admin/free-resources/resource-form";
import { DeleteResourceButton, ResourceStatusControls } from "@/components/admin/free-resources/resource-controls";
import { SecureFileViewer } from "@/components/free/secure-file-viewer";
import { ImageGallery } from "@/components/free/image-gallery";
import { ImageManager } from "@/components/admin/free-resources/image-manager";
import { ThumbnailEditor } from "@/components/admin/thumbnail-editor";

export const instant = false;

export default async function FreeResourceAdminPage({
  params,
}: {
  params: Promise<{ resourceId: string }>;
}) {
  const staff = await requireCapability("content.edit");
  const { resourceId } = await params;
  if (!UUID_RE.test(resourceId)) notFound();

  const { data: resource, error } = await staff.supabase
    .from("free_resources")
    .select("id, course_id, subject_id, title, description, resource_type, mime_type, file_size_bytes, external_url, thumbnail_path, status, created_at, updated_at, courses(title, slug, status, access_mode), subjects(title)")
    .eq("id", resourceId)
    .maybeSingle();
  if (error) return <div className="error-box" role="alert">This resource could not be loaded. Refresh the page to try again.</div>;
  if (!resource) notFound();

  const course = resource.courses as unknown as { title: string; slug: string; status: string; access_mode: string } | null;
  const subject = resource.subjects as unknown as { title: string } | null;
  const status = resource.status as ContentStatus;
  const type = resource.resource_type as ResourceType;
  const canPublish = staff.can("content.publish");
  const canEdit = status === "draft" || canPublish;
  const backHref = resource.subject_id ? `/admin/subjects/${resource.subject_id}` : `/admin/courses/${resource.course_id}`;
  const link = type === "url" ? safeHttpsUrl(resource.external_url) : null;

    let images: { id: string; file_size_bytes: number }[] = [];
  if (type === "image") {
    const { data } = await staff.supabase
      .from("free_resource_images")
      .select("id, file_size_bytes")
      .eq("resource_id", resource.id)
      .order("sort_order")
      .order("id");
    images = (data ?? []) as { id: string; file_size_bytes: number }[];
  }

  const visibleToPublic =
    status === "published" && course?.status === "published" && course?.access_mode === "free";

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Courses", href: "/admin/courses" },
          { label: course?.title ?? "Course", href: `/admin/courses/${resource.course_id}` },
          ...(subject ? [{ label: subject.title, href: backHref }] : []),
          { label: resource.title },
        ]}
      />
      <PageHeader
        title={resource.title}
        description={`${TYPE_LABEL[type]}${formatBytes(resource.file_size_bytes) ? ` · ${formatBytes(resource.file_size_bytes)}` : ""}`}
        actions={<StatusBadge status={status} />}
      />

      {status === "published" && !visibleToPublic && (
        <div className="error-box" role="status" style={{ marginBottom: "1rem" }}>
          This resource is published, but its course is not a published free-access course, so students cannot see it yet.
        </div>
      )}

      <div className="admin-form-grid" style={{ maxWidth: "52rem" }}>
        <section className="surface-card" aria-labelledby="details-heading">
          <h2 id="details-heading" className="section-title admin-section-title">Details</h2>
          {canEdit ? (
            <ResourceForm
              mode="edit"
              resourceId={resource.id}
              resourceType={type}
              backHref={backHref}
              initial={{ title: resource.title, description: resource.description ?? "", url: resource.external_url ?? "" }}
            />
          ) : (
            <p className="muted-copy" role="status">This resource is {status}. Only an administrator can edit it.</p>
          )}
          <p className="admin-stat-sub" style={{ marginTop: "1rem" }}>
            Created {formatDateTime(resource.created_at)} · Updated {formatDateTime(resource.updated_at)}
          </p>
        </section>
                {type === "image" && (
          <section className="surface-card" aria-labelledby="images-heading">
            <h2 id="images-heading" className="section-title admin-section-title">Images</h2>
            <ImageManager
              resourceId={resource.id}
              courseId={resource.course_id}
              subjectId={resource.subject_id}
              images={images}
              canEdit={canEdit}
            />
          </section>
        )}

        {canPublish && (
          <section className="surface-card" aria-labelledby="status-heading">
            <h2 id="status-heading" className="section-title admin-section-title">Publication</h2>
            <p className="muted-copy" style={{ marginBottom: "1rem", fontSize: "0.92rem" }}>
              {status === "published" ? "This resource is visible to students." : status === "archived" ? "This resource is archived and hidden." : "This resource is a draft and hidden from students."}
            </p>
            <ResourceStatusControls resourceId={resource.id} status={status} />
          </section>
        )}

        <section className="surface-card" aria-labelledby="thumb-heading">
          <h2 id="thumb-heading" className="section-title admin-section-title">Thumbnail</h2>
          <ThumbnailEditor kind="resource" entityId={resource.id} currentPath={resource.thumbnail_path ?? null} canEdit={canEdit} />
        </section>
        
        <section className="surface-card" aria-labelledby="preview-heading">
          <h2 id="preview-heading" className="section-title admin-section-title">Preview</h2>
          <p className="muted-copy" style={{ marginBottom: "1rem", fontSize: "0.92rem" }}>
            This is exactly what students see. Previewing works for drafts too.
          </p>
          {type === "url" ? (
            link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="primary-button">Open Resource</a>
            ) : (
              <div className="error-box" role="alert">The saved link is not a valid https address.</div>
            )
                    ) : type === "image" ? (
            <ImageGallery endpoint={`/api/admin/free-resources/${resource.id}/file`} imageIds={images.map((i) => i.id)} title={resource.title} />
          ) : (
            <SecureFileViewer endpoint={`/api/admin/free-resources/${resource.id}/file`} title={resource.title} />
          )}
        </section>

        {status === "draft" && (
          <section className="surface-card" aria-labelledby="danger-heading">
            <h2 id="danger-heading" className="section-title admin-section-title">Delete</h2>
            <p className="muted-copy" style={{ marginBottom: "1rem", fontSize: "0.92rem" }}>
              Only draft resources can be deleted. The uploaded file is removed too.
            </p>
            <DeleteResourceButton resourceId={resource.id} title={resource.title} redirectTo={backHref} />
          </section>
        )}

        <Link href={backHref} className="text-link">← Back</Link>
      </div>
    </>
  );
}