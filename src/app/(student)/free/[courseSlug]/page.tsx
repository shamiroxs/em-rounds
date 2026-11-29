import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { bySort } from "@/lib/learning";
import { groupBySubject, loadPublishedFreeResources } from "@/lib/free-content";
import { CourseLevelResources, FreeResourceRows } from "@/components/free/free-resources";

export default async function FreeCoursePage({
  params,
}: {
  params: Promise<{ courseSlug: string }>;
}) {
  const { courseSlug } = await params;
  const supabase = await createClient();

  // Only a PUBLISHED, FREE course is returned. Paid courses are a 404 here.
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description")
    .eq("slug", courseSlug)
    .eq("status", "published")
    .eq("access_mode", "free")
    .maybeSingle();
  if (!course) notFound();

  const [resources, subjectsRes] = await Promise.all([
    loadPublishedFreeResources(supabase, course.id),
    supabase
      .from("subjects")
      .select("id, title, description, sort_order")
      .eq("course_id", course.id)
      .eq("status", "published"),
  ]);
  const { courseLevel, bySubject } = groupBySubject(resources);
  const subjects = (subjectsRes.data ?? [])
    .filter((s) => (bySubject.get(s.id)?.length ?? 0) > 0)
    .sort(bySort);

  return (
    <>
      <Link href="/free" className="text-link breadcrumb">
        <ChevronLeft size={16} aria-hidden /> Free Library
      </Link>
      <h1 className="page-title" style={{ marginTop: "0.75rem" }}>{course.title}</h1>
      <div style={{ margin: "0.25rem 0" }}><span className="badge badge-success">Free</span></div>
      {course.description && <p className="prose-text muted-copy">{course.description}</p>}

      <CourseLevelResources resources={courseLevel} />

      {subjects.map((s) => (
        <section key={s.id} className="surface-card" style={{ marginTop: "1.25rem" }}>
          <h2 className="section-title" style={{ fontSize: "1.15rem" }}>{s.title}</h2>
          {s.description && <p className="muted-copy" style={{ fontSize: "0.9rem" }}>{s.description}</p>}
          <div style={{ marginTop: "0.5rem" }}>
            <FreeResourceRows resources={bySubject.get(s.id) ?? []} />
          </div>
        </section>
      ))}

      {resources.length === 0 && (
        <div className="empty-state" style={{ marginTop: "1.25rem" }}>
          <h2 className="section-title">Content coming soon</h2>
          <p>No resources have been published in this course yet.</p>
        </div>
      )}
    </>
  );
}