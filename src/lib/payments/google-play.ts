import { createSign } from "node:crypto";

// Talks to the Google Play Developer API with a service account. Server-only.
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";

type PlayConfig = { packageName: string; productId: string; clientEmail: string; privateKey: string };

export function getPlayConfig(): PlayConfig | null {
  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim();
  const productId = process.env.GOOGLE_PLAY_PRODUCT_ID?.trim();
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!packageName || !productId || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!parsed.client_email || !parsed.private_key) return null;
    return {
      packageName,
      productId,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

/** The product (SKU) id shown to the app. Not a secret. */
export function getPlayProductId(): string | null {
  return process.env.GOOGLE_PLAY_PRODUCT_ID?.trim() || null;
}

export class PlayInvalidPurchaseError extends Error {}

export type PlayPurchase = {
  orderId: string;
  productId: string;
  purchaseState: number; // 0 purchased, 1 canceled (includes refunded), 2 pending
  acknowledgementState: number; // 0 not yet acknowledged, 1 acknowledged
  purchaseType: number | null; // 0 = bought by a license tester
  regionCode: string | null;
};

let cached: { token: string; expiresAt: number } | null = null;

async function accessToken(cfg: PlayConfig): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (value: string) => Buffer.from(value).toString("base64url");
  const header = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64(
    JSON.stringify({ iss: cfg.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(cfg.privateKey).toString("base64url");

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status}).`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("Google sign-in returned no token.");
  cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cached.token;
}

function purchaseUrl(cfg: PlayConfig, purchaseToken: string) {
  return (
    `${API}/${encodeURIComponent(cfg.packageName)}/purchases/products/` +
    `${encodeURIComponent(cfg.productId)}/tokens/${encodeURIComponent(purchaseToken)}`
  );
}

// Always asks for OUR product id, so a token for any other product is rejected by Google.
export async function getPlayPurchase(purchaseToken: string): Promise<PlayPurchase> {
  const cfg = getPlayConfig();
  if (!cfg) throw new Error("Google Play is not configured.");
  const res = await fetch(purchaseUrl(cfg, purchaseToken), {
    headers: { Authorization: `Bearer ${await accessToken(cfg)}` },
    cache: "no-store",
  });
  if (res.status === 400 || res.status === 404 || res.status === 410) throw new PlayInvalidPurchaseError();
  if (!res.ok) throw new Error(`Google Play API error (${res.status}).`);

  const d = (await res.json()) as Record<string, unknown>;
  if (typeof d.orderId !== "string" || !d.orderId) throw new PlayInvalidPurchaseError();
  return {
    orderId: d.orderId,
    productId: typeof d.productId === "string" ? d.productId : cfg.productId,
    purchaseState: typeof d.purchaseState === "number" ? d.purchaseState : -1,
    acknowledgementState: typeof d.acknowledgementState === "number" ? d.acknowledgementState : 0,
    purchaseType: typeof d.purchaseType === "number" ? d.purchaseType : null,
    regionCode: typeof d.regionCode === "string" ? d.regionCode : null,
  };
}

export async function acknowledgePlayPurchase(purchaseToken: string): Promise<void> {
  const cfg = getPlayConfig();
  if (!cfg) throw new Error("Google Play is not configured.");
  const res = await fetch(`${purchaseUrl(cfg, purchaseToken)}:acknowledge`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(cfg)}`, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google Play acknowledge error (${res.status}).`);
}