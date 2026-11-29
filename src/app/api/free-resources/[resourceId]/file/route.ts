import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/free-resources";
import { signFreeFile } from "@/lib/free-content";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Returns a SHORT-LIVED signed URL for one published free file.
// Step 0: the caller must be signed in.
// Step 1: the student's own session asks the database (RLS) whether the resource
//         is a published resource of a published free course. Drafts, archived
//         items and paid-course data are invisible to it.
// Step 2: only then does the server read the private storage path and sign it.


export async function GET(
  _request: Request,
  context: { params: Promise<{ resourceId: string }> },
) {
  const { resourceId } = await context.params;
  const notFound = () => NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });
  if (!UUID_RE.test(resourceId)) return notFound();

  const supabase = await createClient();
  // Signed-in users only.
  const { data: claims } = await supabase.auth.getClaims();
  if (typeof claims?.claims?.sub !== "string") {
    return NextResponse.json({ error: "Please sign in." }, { status: 401, headers: NO_STORE });
  }
  const { data: visible } = await supabase
    .from("free_resources")
    .select("id, resource_type")
    .eq("id", resourceId)
    .eq("status", "published")
    .maybeSingle();
  if (!visible || visible.resource_type === "url") return notFound();

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503, headers: NO_STORE });
  }
  const { data: row } = await admin
    .from("free_resources")
    .select("storage_path, resource_type, status")
    .eq("id", resourceId)
    .eq("status", "published")
    .maybeSingle();
  if (!row?.storage_path) return notFound();

  const url = await signFreeFile(row.storage_path);
  if (!url) {
    return NextResponse.json({ error: "The file is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json(
    { url, resourceType: row.resource_type, expiresIn: SIGNED_URL_TTL_SECONDS },
    { headers: NO_STORE },
  );
}