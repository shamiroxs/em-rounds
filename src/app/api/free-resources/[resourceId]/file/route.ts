import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/free-resources";
import { signFreeFile } from "@/lib/free-content";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Returns a SHORT-LIVED signed URL for one published free file.
// PDF:   GET /api/free-resources/<id>/file
// Image: GET /api/free-resources/<id>/file?image=<imageId>   (one image of the gallery)
// Step 0: the caller must be signed in.
// Step 1: the student's own session asks the database (RLS) whether the resource
//         (and image) is visible: published, in a published free course. Drafts,
//         archived items and paid-course data are invisible to it.
// Step 2: only then does the server read the private storage path and sign it.
export async function GET(
  request: Request,
  context: { params: Promise<{ resourceId: string }> },
) {
  const { resourceId } = await context.params;
  const notFound = () => NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });
  if (!UUID_RE.test(resourceId)) return notFound();

  const supabase = await createClient();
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

  let storagePath: string | null = null;
  if (visible.resource_type === "image") {
    const imageId = new URL(request.url).searchParams.get("image");
    if (!imageId || !UUID_RE.test(imageId)) return notFound();
    const { data: image } = await supabase
      .from("free_resource_images")
      .select("id")
      .eq("id", imageId)
      .eq("resource_id", resourceId)
      .maybeSingle();
    if (!image) return notFound();
    const { data: row } = await admin
      .from("free_resource_images")
      .select("storage_path")
      .eq("id", imageId)
      .eq("resource_id", resourceId)
      .maybeSingle();
    storagePath = row?.storage_path ?? null;
  } else {
    const { data: row } = await admin
      .from("free_resources")
      .select("storage_path")
      .eq("id", resourceId)
      .eq("status", "published")
      .maybeSingle();
    storagePath = row?.storage_path ?? null;
  }
  if (!storagePath) return notFound();

  const url = await signFreeFile(storagePath);
  if (!url) {
    return NextResponse.json({ error: "The file is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json(
    { url, resourceType: visible.resource_type, expiresIn: SIGNED_URL_TTL_SECONDS },
    { headers: NO_STORE },
  );
}