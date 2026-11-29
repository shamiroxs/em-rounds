import { NextResponse } from "next/server";
import { authorizeAction } from "@/lib/admin/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/free-resources";
import { signFreeFile } from "@/lib/free-content";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Staff-only preview: also works for DRAFT resources, so staff can check a file
// before it is published. Visitors are rejected by authorizeAction.
export async function GET(
  _request: Request,
  context: { params: Promise<{ resourceId: string }> },
) {
  const { resourceId } = await context.params;
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return NextResponse.json({ error: "Not allowed." }, { status: 403, headers: NO_STORE });
  if (!UUID_RE.test(resourceId)) return NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Unavailable." }, { status: 503, headers: NO_STORE });

  const { data: row } = await admin
    .from("free_resources")
    .select("storage_path, resource_type")
    .eq("id", resourceId)
    .maybeSingle();
  if (!row?.storage_path) return NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });

  const url = await signFreeFile(row.storage_path);
  if (!url) return NextResponse.json({ error: "The file is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  return NextResponse.json({ url, resourceType: row.resource_type, expiresIn: SIGNED_URL_TTL_SECONDS }, { headers: NO_STORE });
}