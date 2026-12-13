// Browser-only. Talks to Google Play Billing through the Digital Goods API and the Payment Request API
// (available inside an Android app packaged as a Trusted Web Activity).
export const PLAY_BILLING_URI = "https://play.google.com/billing";

type ItemDetails = { itemId: string; title: string; price: { currency: string; value: string } };
type PurchaseDetails = { itemId: string; purchaseToken: string };
export type PlayService = {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
  listPurchases(): Promise<PurchaseDetails[]>;
};

declare global {
  interface Window {
    getDigitalGoodsService?: (provider: string) => Promise<PlayService>;
  }
}

/** Returns the service only inside the Play app. In a normal browser it is null. */
export async function getPlayBillingService(): Promise<PlayService | null> {
  if (typeof window === "undefined" || typeof window.getDigitalGoodsService !== "function") return null;
  try {
    return await window.getDigitalGoodsService(PLAY_BILLING_URI);
  } catch {
    return null;
  }
}

export type PlayProduct = { title: string; priceLabel: string };

export async function loadPlayProduct(service: PlayService, sku: string): Promise<PlayProduct | null> {
  const details = await service.getDetails([sku]);
  const item = details.find((d) => d.itemId === sku);
  if (!item) return null;
  let priceLabel = `${item.price.currency} ${item.price.value}`;
  try {
    priceLabel = new Intl.NumberFormat(navigator.language, {
      style: "currency",
      currency: item.price.currency,
      minimumFractionDigits: 0,
    }).format(Number(item.price.value));
  } catch {
    /* keep the plain label */
  }
  return { title: item.title, priceLabel };
}

/** The purchase token of an earlier purchase of this product on this Google account, if any. */
export async function findOwnedPurchase(service: PlayService, sku: string): Promise<string | null> {
  const purchases = await service.listPurchases();
  return purchases.find((p) => p.itemId === sku)?.purchaseToken ?? null;
}

export async function startPlayPurchase(sku: string): Promise<{
  purchaseToken: string;
  complete: (result: PaymentComplete) => Promise<void>;
}> {
  const methods = [{ supportedMethods: PLAY_BILLING_URI, data: { sku } }];
  // Required by the Payment Request API, but ignored by Google Play Billing (it uses the Play Console price).
  const details = { total: { label: "Total", amount: { currency: "USD", value: "0" } } };
  const request = new PaymentRequest(methods, details);
  const response = await request.show(); // rejects with AbortError when the user cancels
  const purchaseToken = (response.details as { purchaseToken?: unknown }).purchaseToken;
  if (typeof purchaseToken !== "string" || !purchaseToken) {
    await response.complete("fail");
    throw new Error("No purchase token returned.");
  }
  return { purchaseToken, complete: (result) => response.complete(result) };
}