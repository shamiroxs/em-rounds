import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthedUser } from "@/lib/payments/server";
import { getPlayConfig } from "@/lib/payments/google-play";
import { fulfilPlayPurchase } from "@/lib/payments/play-process";

const MESSAGES = {
  invalid: "This purchase could not be verified.",
  canceled: "This purchase was canceled or refunded.",
  linked_elsewhere: "This Google Play purchase is already linked to another account.",
} as const;

export async function POST(request: Request) {
  const user = await getAuthedUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const admin = createAdminClient();
  if (!admin || !getPlayConfig()) {
    return NextResponse.json({ error: "Purchases are not available right now." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { purchaseToken?: unknown } | null;
  const token = body?.purchaseToken;
  if (typeof token !== "string" || !/^[A-Za-z0-9._-]{20,1500}$/.test(token)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    // The user id comes from the verified session, never from the request body.
    const result = await fulfilPlayPurchase(admin, user.userId, token);
    if (result.status === "paid") return NextResponse.json({ status: "paid" });
    if (result.status === "pending") return NextResponse.json({ status: "pending" });
    return NextResponse.json({ status: "failed", error: MESSAGES[result.reason] }, { status: 400 });
  } catch (e) {
    console.error("Play verification failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 500 });
  }
}