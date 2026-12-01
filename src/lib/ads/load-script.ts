// Browser-only. Loads Google's official AdSense script once, asynchronously, and only
// when an eligible user is on an allowed page. If it is blocked (ad blocker, network),
// the promise rejects and the page simply carries on without ads.
let pending: Promise<void> | null = null;

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function loadAdSenseScript(clientId: string): Promise<void> {
  if (typeof document === "undefined") return Promise.reject(new Error("no document"));
  if (pending) return pending;
  pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    script.onload = () => resolve();
    script.onerror = () => {
      pending = null;
      script.remove();
      reject(new Error("AdSense script unavailable"));
    };
    document.head.appendChild(script);
  });
  return pending;
}