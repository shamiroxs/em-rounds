import { NextResponse } from "next/server";
import { authorizeAction } from "@/lib/admin/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/free-resources";
import { signFreeFile } from "@/lib/free-content";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Staff-only preview: also works for DRAFT resources, so staff can check a file
// before it is published. Images: add ?image=<imageId>.
export async function GET(
  request: Request,
  context: { params: Promise<{ resourceId: string }> },
) {
  const { resourceId } = await context.params;
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return NextResponse.json({ error: "Not allowed." }, { status: 403, headers: NO_STORE });
  const notFound = () => NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });
  if (!UUID_RE.test(resourceId)) return notFound();

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Unavailable." }, { status: 503, headers: NO_STORE });

  const { data: parent } = await admin
    .from("free_resources")
    .select("storage_path, resource_type")
    .eq("id", resourceId)
    .maybeSingle();
  if (!parent || parent.resource_type === "url") return notFound();

  let storagePath: string | null = parent.storage_path;
  if (parent.resource_type === "image") {
    const imageId = new URL(request.url).searchParams.get("image");
    if (!imageId || !UUID_RE.test(imageId)) return notFound();
    const { data: row } = await admin
      .from("free_resource_images")
      .select("storage_path")
      .eq("id", imageId)
      .eq("resource_id", resourceId)
      .maybeSingle();
    storagePath = row?.storage_path ?? null;
  }
  if (!storagePath) return notFound();

  const url = await signFreeFile(storagePath);
  if (!url) return NextResponse.json({ error: "The file is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  return NextResponse.json({ url, resourceType: parent.resource_type, expiresIn: SIGNED_URL_TTL_SECONDS }, { headers: NO_STORE });
}