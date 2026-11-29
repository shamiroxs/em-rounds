import Link from "next/link";
import { BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Free Library · EM ROUNDS with PK" };

export default async function FreeLibraryPage() {
  const supabase = await createClient();
  const { data: courses, error } = await supabase
    .from("courses")
    .select("id, slug, title, description")
    .eq("status", "published")
    .eq("access_mode", "free")
    .order("sort_order")
    .order("title");
  if (error) throw new Error("Could not load the free library.");

  return (
    <>
      <h1 className="page-title">Free Library</h1>
      <p className="muted-copy">Free emergency medicine resources. No purchase needed.</p>

      {!courses || courses.length === 0 ? (
        <div className="empty-state" style={{ marginTop: "1.25rem" }}>
          <BookOpen size={32} aria-hidden />
          <h2 className="section-title">No free resources yet</h2>
          <p>New free resources will appear here when they are published.</p>
        </div>
      ) : (
        <div className="card-grid">
          {courses.map((c) => (
            <Link key={c.id} href={`/free/${c.slug}`} className="course-card">
              <div className="course-cover" aria-hidden>{c.title.charAt(0).toUpperCase()}</div>
              <div><span className="badge badge-success">Free</span></div>
              <h2 className="section-title" style={{ fontSize: "1.1rem" }}>{c.title}</h2>
              {c.description && (
                <p className="muted-copy" style={{ fontSize: "0.9rem" }}>
                  {c.description.length > 140 ? c.description.slice(0, 140) + "…" : c.description}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}