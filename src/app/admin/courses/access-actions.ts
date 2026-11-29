"use server";

import { revalidatePath } from "next/cache";
import { authorizeAction } from "@/lib/admin/access";
import { writeAuditLog } from "@/lib/admin/audit";
import { UUID_RE } from "@/lib/learning";

export type AccessResult = { ok: true } | { ok: false; error: string };

// Administrators only. The database also refuses this change for any other role.
export async function setCourseAccessMode(courseId: string, mode: string): Promise<AccessResult> {
  const auth = await authorizeAction("content.publish");
  if (!auth.ok) return auth;
  const { staff } = auth;

  if (!UUID_RE.test(courseId)) return { ok: false, error: "Invalid course." };
  if (mode !== "free" && mode !== "paid") return { ok: false, error: "Invalid access mode." };

  const { data: course, error: readError } = await staff.supabase
    .from("courses")
    .select("id, slug, title, access_mode")
    .eq("id", courseId)
    .maybeSingle();
  if (readError) return { ok: false, error: "The course could not be loaded." };
  if (!course) return { ok: false, error: "Course not found." };
  if (course.access_mode === mode) return { ok: true };

  // A course that has been sold must never silently become free.
  if (mode === "free") {
    const [rules, entitlements] = await Promise.all([
      staff.supabase.from("product_access_rules").select("id", { count: "exact", head: true }).eq("course_id", courseId),
      staff.supabase.from("entitlements").select("id", { count: "exact", head: true }).eq("course_id", courseId),
    ]);
    if (rules.error || entitlements.error) {
      return { ok: false, error: "Could not check whether this course has been sold. Nothing was changed." };
    }
    if ((rules.count ?? 0) > 0 || (entitlements.count ?? 0) > 0) {
      return {
        ok: false,
        error: "This course is linked to a purchase product or student access, so it cannot be made free here.",
      };
    }
  }

  const { data: updated, error } = await staff.supabase
    .from("courses")
    .update({ access_mode: mode })
    .eq("id", courseId)
    .eq("access_mode", course.access_mode)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Access mode change failed:", error.code, error.message);
    return { ok: false, error: "The access mode could not be changed." };
  }
  if (!updated) return { ok: false, error: "The course changed while you were working. Refresh and try again." };

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "course.access_mode",
    entityType: "course",
    entityId: courseId,
    details: { title: course.title, from: course.access_mode, to: mode },
  });

  revalidatePath("/admin/courses");
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/learn");
  revalidatePath("/free");
  revalidatePath(`/free/${course.slug}`);
  revalidatePath(`/learn/${course.slug}`);
  return { ok: true };
}