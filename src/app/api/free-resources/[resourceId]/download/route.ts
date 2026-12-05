import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { MIME_EXT, safeFileName } from "@/lib/free-resources";
import { signFreeFile } from "@/lib/free-content";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Download plan for one published free resource. Signed-in users only.
//   PDF, or an image resource with ONE image -> { mode: "single", url, filename }
//        (url is a short-lived signed link that makes the browser save the file as is)
//   Image resource with 2+ images             -> { mode: "zip", zipName, images: [{ id, name }] }
//        (the browser fetches each image through /file?image=<id> and zips them)
// Access rule: the student's own session must be able to see the resource (RLS: published,
// in a published free course). Only then does the server read the private storage path.
export async function GET(
  _request: Request,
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

  const { data: resource } = await supabase
    .from("free_resources")
    .select("id, title, resource_type")
    .eq("id", resourceId)
    .eq("status", "published")
    .maybeSingle();
  if (!resource || resource.resource_type === "url") return notFound();

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Unavailable." }, { status: 503, headers: NO_STORE });

  const base = safeFileName(resource.title as string);
  const unavailable = () =>
    NextResponse.json({ error: "The file is temporarily unavailable." }, { status: 503, headers: NO_STORE });

  if (resource.resource_type === "pdf") {
    const { data: row } = await admin
      .from("free_resources")
      .select("storage_path")
      .eq("id", resourceId)
      .eq("status", "published")
      .maybeSingle();
    if (!row?.storage_path) return notFound();
    const filename = `${base}.pdf`;
    const url = await signFreeFile(row.storage_path, filename);
    return url ? NextResponse.json({ mode: "single", url, filename }, { headers: NO_STORE }) : unavailable();
  }

  // Image resource: the ids/types come from the student's session (RLS), paths from the server.
  const { data: images } = await supabase
    .from("free_resource_images")
    .select("id, mime_type")
    .eq("resource_id", resourceId)
    .order("sort_order")
    .order("id");
  if (!images || images.length === 0) return notFound();

  const extOf = (mime: unknown) => MIME_EXT[String(mime)] ?? "jpg";

  if (images.length === 1) {
    const { data: row } = await admin
      .from("free_resource_images")
      .select("storage_path")
      .eq("id", images[0].id)
      .eq("resource_id", resourceId)
      .maybeSingle();
    if (!row?.storage_path) return notFound();
    const filename = `${base}.${extOf(images[0].mime_type)}`;
    const url = await signFreeFile(row.storage_path, filename);
    return url ? NextResponse.json({ mode: "single", url, filename }, { headers: NO_STORE }) : unavailable();
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  return NextResponse.json(
    {
      mode: "zip",
      zipName: `${base}.zip`,
      images: images.map((img, i) => ({
        id: img.id as string,
        name: `${pad(i + 1)}-${base}.${extOf(img.mime_type)}`,
      })),
    },
    { headers: NO_STORE },
  );
}