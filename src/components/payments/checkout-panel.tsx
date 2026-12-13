"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { CheckoutButton } from "@/components/payments/checkout-button";
import {
  findOwnedPurchase,
  getPlayBillingService,
  loadPlayProduct,
  startPlayPurchase,
  type PlayProduct,
  type PlayService,
} from "@/lib/payments/play-client";

type Mode = "detecting" | "web" | "play";
type ProductState = "loading" | "ready" | "missing";

function Benefits() {
  return (
    <ul className="muted-copy" style={{ paddingLeft: "1.1rem", marginBottom: "1.25rem", lineHeight: 1.7 }}>
      <li>Pay once.</li>
      <li>Access to the entire platform, forever.</li>
    </ul>
  );
}

async function verifyOnServer(
  purchaseToken: string,
): Promise<{ status: "paid" | "pending" | "failed"; error?: string }> {
  const res = await fetch("/api/payments/play/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ purchaseToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.status === "paid") return { status: "paid" };
  if (res.ok && data.status === "pending") return { status: "pending" };
  if (res.status === 400 && data.status === "failed") return { status: "failed", error: data.error };
  throw new Error("verify failed");
}

const PENDING_TEXT =
  "Your purchase is still pending with Google Play. Access activates once it completes. Reopen this page afterwards.";

// Chooses the payment method:
//   inside the Android app  -> Google Play Billing ONLY (Razorpay is never shown there)
//   on the web              -> the existing Razorpay checkout
export function CheckoutPanel({ webPrice, playSku }: { webPrice: string; playSku: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("detecting");
  const [product, setProduct] = useState<PlayProduct | null>(null);
  const [productState, setProductState] = useState<ProductState>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const serviceRef = useRef<PlayService | null>(null);

  const finish = useCallback(() => {
    toast.success("Purchase confirmed. Welcome aboard!");
    router.push("/learn");
    router.refresh();
  }, [router]);

  // Re-checks Google's record of what this account already bought (handles a payment that was
  // made but not confirmed, e.g. the connection dropped).
  const restore = useCallback(
    async (manual: boolean) => {
      const service = serviceRef.current;
      if (!service || !playSku) return;
      setBusy(true);
      try {
        const token = await findOwnedPurchase(service, playSku);
        if (!token) {
          if (manual) toast.info("No earlier Google Play purchase was found for this Google account.");
          return;
        }
        setMessage("Confirming your purchase…");
        const result = await verifyOnServer(token);
        if (result.status === "paid") return finish();
        setMessage(result.status === "pending" ? PENDING_TEXT : (result.error ?? "This purchase could not be verified."));
      } catch {
        setMessage(null);
        if (manual) toast.error("Could not check your purchases. Please try again.");
      } finally {
        setBusy(false);
      }
    },
    [playSku, finish],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const service = await getPlayBillingService();
      if (cancelled) return;
      if (!service) {
        setMode("web");
        return;
      }
      serviceRef.current = service;
      setMode("play");
      if (!playSku) {
        setProductState("missing");
        return;
      }
      try {
        const p = await loadPlayProduct(service, playSku);
        if (cancelled) return;
        setProduct(p);
        setProductState(p ? "ready" : "missing");
      } catch {
        if (!cancelled) setProductState("missing");
      }
      if (!cancelled) void restore(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [playSku, restore]);

  async function buy() {
    if (!playSku) return;
    setBusy(true);
    setMessage(null);
    try {
      const purchase = await startPlayPurchase(playSku);
      setMessage("Confirming your purchase…");
      try {
        const result = await verifyOnServer(purchase.purchaseToken);
        if (result.status === "paid") {
          await purchase.complete("success").catch(() => undefined);
          finish();
          return;
        }
        if (result.status === "pending") {
          await purchase.complete("unknown").catch(() => undefined);
          setMessage(PENDING_TEXT);
          return;
        }
        await purchase.complete("fail").catch(() => undefined);
        setMessage(result.error ?? "This purchase could not be verified.");
      } catch {
        await purchase.complete("unknown").catch(() => undefined);
        setMessage(
          "We could not confirm your purchase yet. Your access will activate soon. If it does not, tap “Restore purchase”.",
        );
      }
    } catch (error) {
      // An AbortError means the user closed the Google Play window.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error("The purchase could not be completed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (mode === "detecting") {
    return <div className="skeleton" style={{ height: "9rem" }} aria-busy="true" aria-label="Loading checkout" />;
  }

  if (mode === "web") {
    return (
      <>
        <p className="page-title" style={{ margin: "1.25rem 0" }}>{webPrice}</p>
        <Benefits />
        <CheckoutButton />
      </>
    );
  }

  return (
    <>
      <p className="page-title" style={{ margin: "1.25rem 0" }}>
        {productState === "ready" && product ? product.priceLabel : productState === "loading" ? "…" : ""}
      </p>
      <Benefits />
      {productState === "missing" ? (
        <p className="muted-copy" role="status">Lifetime access is not available in the app right now.</p>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
          <button className="primary-button btn-compact" onClick={buy} disabled={busy || productState !== "ready"}>
            <Lock size={18} aria-hidden /> {busy ? "Please wait…" : "Buy with Google Play"}
          </button>
          <button className="secondary-button btn-compact" onClick={() => void restore(true)} disabled={busy}>
            Restore purchase
          </button>
        </div>
      )}
      {message && (
        <p className="muted-copy" role="status" style={{ marginTop: "0.75rem" }}>{message}</p>
      )}
    </>
  );
}