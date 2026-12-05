import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/learning";
import { safeHttpsUrl } from "@/lib/free-resources";
import { FREE_RESOURCE_COLUMNS, type FreeResource } from "@/lib/free-content";
import { SecureFileViewer } from "@/components/free/secure-file-viewer";
import { ImageGallery } from "@/components/free/image-gallery";

export default async function FreeResourcePage({
  params,
}: {
  params: Promise<{ resourceId: string }>;
}) {
  const { resourceId } = await params;
  if (!UUID_RE.test(resourceId)) notFound();

  const supabase = await createClient();
  // This page sits in the student area, so the login is already required. The database
  // also only returns a PUBLISHED resource of a PUBLISHED FREE course.
  const { data } = await supabase
    .from("free_resources")
    .select(FREE_RESOURCE_COLUMNS)
    .eq("id", resourceId)
    .eq("status", "published")
    .maybeSingle();
  if (!data) notFound();
  const resource = data as unknown as FreeResource;

  const { data: course } = await supabase
    .from("courses")
    .select("slug, title")
    .eq("id", resource.course_id)
    .maybeSingle();
  if (!course) notFound();

  const link = resource.resource_type === "url" ? safeHttpsUrl(resource.external_url) : null;
  if (resource.resource_type === "url" && !link) notFound();

  // Gallery: the ids of the images, in slide order (the database only returns them
  // for a resource the student may see). Files are fetched one by one in the browser.
  let imageIds: string[] = [];
  if (resource.resource_type === "image") {
    const { data: images } = await supabase
      .from("free_resource_images")
      .select("id")
      .eq("resource_id", resource.id)
      .order("sort_order")
      .order("id");
    imageIds = (images ?? []).map((i) => i.id as string);
  }

  return (
    <>
      <Link href={`/learn/${course.slug}`} className="text-link breadcrumb">
        <ChevronLeft size={16} aria-hidden /> {course.title}
      </Link>
      <h1 className="page-title" style={{ marginTop: "0.75rem" }}>{resource.title}</h1>
      {resource.description && <p className="prose-text muted-copy">{resource.description}</p>}

      <div style={{ marginTop: "1.25rem" }}>
        {link ? (
          <div className="surface-card" style={{ maxWidth: "36rem" }}>
            <p className="muted-copy" style={{ marginBottom: "1rem" }}>
              This resource is on another website ({new URL(link).hostname}). It opens in a new tab.
            </p>
            <a href={link} target="_blank" rel="noopener noreferrer" className="primary-button">
              <ExternalLink size={18} aria-hidden style={{ marginRight: "0.4rem" }} /> Open Resource
            </a>
          </div>
        ) : (
          <>
                        {resource.resource_type === "pdf" && (
              <SecureFileViewer
                endpoint={`/api/free-resources/${resource.id}/file`}
                title={resource.title}
                downloadResourceId={resource.id}
              />
            )}
            {resource.resource_type === "image" && (
              <ImageGallery
                endpoint={`/api/free-resources/${resource.id}/file`}
                imageIds={imageIds}
                title={resource.title}
                downloadResourceId={resource.id}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}