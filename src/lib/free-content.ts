import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_BUCKET, SIGNED_URL_TTL_SECONDS, type ResourceType } from "@/lib/free-resources";

export type FreeResource = {
  id: string;
  course_id: string;
  subject_id: string | null;
  title: string;
  description: string | null;
  resource_type: ResourceType;
  mime_type: string | null;
  file_size_bytes: number | null;
  external_url: string | null;
  sort_order: number;
  thumbnail_path: string | null;
};

// storage_path is deliberately NOT in this list: it is never readable by visitors.
export const FREE_RESOURCE_COLUMNS =
  "id, course_id, subject_id, title, description, resource_type, mime_type, file_size_bytes, external_url, sort_order, thumbnail_path";
  
/**
 * Published resources of one course. Uses the VISITOR'S client, so the database
 * rule (published resource + published free course) decides what is returned.
 */
export async function loadPublishedFreeResources(
  supabase: SupabaseClient,
  courseId: string,
): Promise<FreeResource[]> {
  const { data, error } = await supabase
    .from("free_resources")
    .select(FREE_RESOURCE_COLUMNS)
    .eq("course_id", courseId)
    .eq("status", "published")
    .order("sort_order")
    .order("title")
    .order("id");
  if (error) throw new Error("Could not load resources.");
  return (data ?? []) as FreeResource[];
}

export function groupBySubject(resources: FreeResource[]) {
  const courseLevel: FreeResource[] = [];
  const bySubject = new Map<string, FreeResource[]>();
  for (const r of resources) {
    if (!r.subject_id) courseLevel.push(r);
    else bySubject.set(r.subject_id, [...(bySubject.get(r.subject_id) ?? []), r]);
  }
  return { courseLevel, bySubject };
}

/**
 * Creates a short-lived signed URL for ONE file. Callers must have authorised
 * the request first. Server-only (uses the service role).
 */
export async function signFreeFile(storagePath: string, downloadName?: string): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.storage
    .from(FREE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, downloadName ? { download: downloadName } : undefined);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}