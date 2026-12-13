import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlayConfig } from "@/lib/payments/google-play";
import { processPlayNotification, sanitizePlayNotification } from "@/lib/payments/play-process";

function secretMatches(expected: string, given: string) {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Google Pub/Sub push endpoint for Real-time developer notifications.
// Authenticated by a shared secret in the URL (?secret=...), set when creating the subscription.
export async function POST(request: Request) {
  const secret = process.env.GOOGLE_PLAY_RTDN_SECRET;
  const given = new URL(request.url).searchParams.get("secret");
  if (!secret || !given || !secretMatches(secret, given)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    message?: { data?: string; messageId?: string };
  } | null;
  const messageId = body?.message?.messageId;
  const data = body?.message?.data;
  if (typeof messageId !== "string" || typeof data !== "string") {
    return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  }

  let note: Record<string, unknown>;
  try {
    note = JSON.parse(Buffer.from(data, "base64").toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const config = getPlayConfig();
  const admin = createAdminClient();
  if (!config || !admin) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  if (note.packageName !== config.packageName) return NextResponse.json({ ok: true, ignored: true });

  const summary = sanitizePlayNotification(note);

  // Event-level deduplication (same pattern as the Razorpay webhook).
  const { error: insertError } = await admin.from("payment_webhook_events").insert({
    provider: "google_play",
    provider_event_id: messageId,
    event_type: summary.type,
    processing_status: "processing",
    payload_sanitized: summary,
  });
  if (insertError) {
    if (insertError.code !== "23505") {
      console.error("Play event insert failed:", insertError.message, insertError.code);
      return NextResponse.json({ error: "Could not store event" }, { status: 500 });
    }
    const { data: existing } = await admin
      .from("payment_webhook_events")
      .select("processing_status")
      .eq("provider", "google_play")
      .eq("provider_event_id", messageId)
      .maybeSingle();
    if (existing && ["processed", "ignored"].includes(existing.processing_status)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  }

  try {
    const outcome = await processPlayNotification(admin, note);
    await admin
      .from("payment_webhook_events")
      .update({ processing_status: outcome, processed_at: new Date().toISOString(), error_message: null })
      .eq("provider", "google_play")
      .eq("provider_event_id", messageId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0, 200) : "Unknown error";
    console.error("Play notification failed:", messageId, message);
    await admin
      .from("payment_webhook_events")
      .update({ processing_status: "failed", error_message: message })
      .eq("provider", "google_play")
      .eq("provider_event_id", messageId);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 }); // Pub/Sub retries
  }
}