import type { SupabaseClient } from "@supabase/supabase-js";
import { PRODUCT_CODE, reconcileOrder } from "@/lib/payments/process";
import {
  PlayInvalidPurchaseError,
  acknowledgePlayPurchase,
  getPlayPurchase,
} from "@/lib/payments/google-play";

// Reuses the existing order / payment / refund tables and reconcileOrder(), which grants or
// revokes entitlements. Orders created here have provider = "google_play" and
// provider_order_id = the Google Play order id (unique, so one purchase = one order).

export type PlayFulfilment =
  | { status: "paid" }
  | { status: "pending" }
  | { status: "failed"; reason: "invalid" | "canceled" | "linked_elsewhere" };

type Order = { id: string; user_id: string; amount_minor: number | string; currency: string };

async function findOrder(admin: SupabaseClient, playOrderId: string): Promise<Order | null> {
  const { data } = await admin
    .from("orders")
    .select("id, user_id, amount_minor, currency")
    .eq("provider_order_id", playOrderId)
    .maybeSingle();
  return (data as Order | null) ?? null;
}

async function createOrder(admin: SupabaseClient, userId: string, playOrderId: string): Promise<Order> {
  const { data: product } = await admin
    .from("access_products")
    .select("id, amount_minor, currency")
    .eq("code", PRODUCT_CODE)
    .maybeSingle();
  if (!product?.amount_minor) throw new Error("Product is not configured.");

  const { data: rule } = await admin
    .from("product_access_rules")
    .select("id")
    .eq("product_id", product.id)
    .eq("scope_type", "platform")
    .limit(1);
  if (!rule || rule.length === 0) throw new Error("Product is not configured.");

  const { data, error } = await admin
    .from("orders")
    .insert({
      user_id: userId,
      product_id: product.id,
      amount_minor: Number(product.amount_minor),
      currency: String(product.currency).trim(),
      provider: "google_play",
      provider_order_id: playOrderId,
      status: "pending",
    })
    .select("id, user_id, amount_minor, currency")
    .single();
  if (error || !data) {
    if (error?.code === "23505") {
      // Two requests raced: use the order that won.
      const existing = await findOrder(admin, playOrderId);
      if (existing) return existing;
    }
    throw new Error("Could not create order.");
  }
  return data as Order;
}

// Called after the phone returns a purchase token. Safe to call repeatedly.
export async function fulfilPlayPurchase(
  admin: SupabaseClient,
  userId: string,
  purchaseToken: string,
): Promise<PlayFulfilment> {
  let purchase;
  try {
    purchase = await getPlayPurchase(purchaseToken);
  } catch (e) {
    if (e instanceof PlayInvalidPurchaseError) return { status: "failed", reason: "invalid" };
    throw e;
  }
  if (purchase.purchaseState === 2) return { status: "pending" };
  if (purchase.purchaseState !== 0) return { status: "failed", reason: "canceled" };

  let order = await findOrder(admin, purchase.orderId);
  if (order && order.user_id !== userId) return { status: "failed", reason: "linked_elsewhere" };
  if (!order) order = await createOrder(admin, userId, purchase.orderId);

  // The recorded amount is our own list price for the product (Google does not return the price).
  const { error: txError } = await admin.from("payment_transactions").upsert(
    {
      order_id: order.id,
      provider: "google_play",
      provider_payment_id: purchase.orderId,
      amount_minor: Number(order.amount_minor),
      currency: String(order.currency).trim(),
      status: "captured",
      provider_payload: {
        product_id: purchase.productId,
        purchase_type: purchase.purchaseType,
        region: purchase.regionCode,
      },
    },
    { onConflict: "provider_payment_id" },
  );
  if (txError) throw new Error("Could not record payment.");

  const state = await reconcileOrder(admin, order.id);
  if (state === "refunded") return { status: "failed", reason: "canceled" };
  if (state !== "paid" && state !== "partially_refunded") throw new Error("Could not activate access.");

  // Acknowledge only AFTER access was granted. Unacknowledged purchases are refunded by Google after 3 days.
  if (purchase.acknowledgementState === 0) {
    try {
      await acknowledgePlayPurchase(purchaseToken);
    } catch (e) {
      console.error("Play acknowledge failed:", e instanceof Error ? e.message : "unknown");
    }
  }
  return { status: "paid" };
}

// ---------- Real-time developer notifications (refunds / chargebacks) ----------

type Json = Record<string, unknown>;

// Minimal summary for the event log. Purchase tokens are never stored.
export function sanitizePlayNotification(note: Json) {
  const voided = note.voidedPurchaseNotification as Json | undefined;
  const oneTime = note.oneTimeProductNotification as Json | undefined;
  return {
    type: voided ? "voidedPurchase" : oneTime ? "oneTimeProduct" : note.testNotification ? "test" : "other",
    order_id: voided?.orderId ?? null,
    product_type: voided?.productType ?? null,
    refund_type: voided?.refundType ?? null,
    notification_type: oneTime?.notificationType ?? null,
  };
}

export async function processPlayNotification(
  admin: SupabaseClient,
  note: Json,
): Promise<"processed" | "ignored"> {
  const voided = note.voidedPurchaseNotification as Json | undefined;
  if (!voided) return "ignored";
  const playOrderId = voided.orderId;
  const purchaseToken = voided.purchaseToken;
  if (typeof playOrderId !== "string" || typeof purchaseToken !== "string") return "ignored";

  const order = await findOrder(admin, playOrderId);
  if (!order) return "ignored"; // not an order of this platform

  // Do not trust the message alone: confirm with Google that the purchase really is canceled/refunded.
  const purchase = await getPlayPurchase(purchaseToken);
  if (purchase.orderId !== playOrderId || purchase.purchaseState !== 1) return "ignored";

  const { error } = await admin.from("refunds").upsert(
    {
      order_id: order.id,
      provider_refund_id: `google_play:${playOrderId}`,
      amount_minor: Number(order.amount_minor),
      status: "processed",
      reason: "Google Play refund or chargeback",
      processed_at: new Date().toISOString(),
    },
    { onConflict: "provider_refund_id" },
  );
  if (error) throw new Error("Could not record refund.");

  // Existing logic: a full refund revokes the entitlement.
  await reconcileOrder(admin, order.id);
  return "processed";
}