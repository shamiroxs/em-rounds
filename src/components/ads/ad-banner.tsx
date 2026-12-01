"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isAdPath } from "@/lib/ads/paths";
import { loadAdSenseScript } from "@/lib/ads/load-script";

// Rendered ONLY when the server has decided this user is eligible. The props are
// public identifiers. Nothing here decides eligibility, and nothing here reads
// browser storage. On excluded pages it renders nothing and loads no script.
export function AdBanner({ clientId, slot }: { clientId: string; slot: string }) {
  const pathname = usePathname();
  const allowed = isAdPath(pathname);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    loadAdSenseScript(clientId)
      .then(() => {
        if (cancelled) return;
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
          setFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed, clientId, pathname]);

  if (!allowed || failed) return null;

  return (
    <aside className="ad-slot" aria-label="Advertisement" key={pathname}>
      <span className="ad-label">Advertisement</span>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={clientId}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}