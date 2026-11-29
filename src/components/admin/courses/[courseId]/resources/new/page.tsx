import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/admin/access";
import { UUID_RE } from "@/lib/learning";
import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { PageHeader } from "@/components/admin/ui";
import { ResourceForm } from "@/components/admin/free-resources/resource-form";

export const instant = false;

export default async function NewResourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ subject?: string }>;
}) {
  const staff = await requireCapability("content.edit");
  const { courseId } = await params;
  const { subject } = await searchParams;
  if (!UUID_RE.test(courseId)) notFound();
  const subjectId = subject && UUID_RE.test(subject) ? subject : null;

  const { data: course } = await staff.supabase
    .from("courses")
    .select("id, title, access_mode")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) notFound();

  let subjectTitle: string | null = null;
  if (subjectId) {
    const { data: s } = await staff.supabase
      .from("subjects")
      .select("id, title, course_id")
      .eq("id", subjectId)
      .maybeSingle();
    if (!s || s.course_id !== courseId) notFound();
    subjectTitle = s.title;
  }

  const backHref = subjectId ? `/admin/subjects/${subjectId}` : `/admin/courses/${courseId}`;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Courses", href: "/admin/courses" },
          { label: course.title, href: `/admin/courses/${courseId}` },
          ...(subjectTitle ? [{ label: subjectTitle, href: backHref }] : []),
          { label: "New resource" },
        ]}
      />
      <PageHeader
        title="New free resource"
        description={subjectTitle ? `Added under the subject “${subjectTitle}”. Saved as a draft.` : "Added directly to the course. Saved as a draft."}
      />
      {course.access_mode !== "free" ? (
        <div className="error-box" role="alert">
          This course is paid-access. Change it to free-access on the course page before adding free resources.
        </div>
      ) : (
        <div className="surface-card" style={{ maxWidth: "42rem" }}>
          <ResourceForm mode="create" courseId={courseId} subjectId={subjectId} backHref={backHref} />
        </div>
      )}
    </>
  );
}