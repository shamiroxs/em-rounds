import { adsenseClientId } from "@/lib/ads/config";

// Serves /ads.txt from the publisher ID in the environment (no ID = 404, so nothing is invented).
// "f08c47fec0942fa0" is Google's standard certification authority ID for AdSense.
export function GET() {
  if (!adsenseClientId) return new Response("Not found", { status: 404 });
  const publisher = adsenseClientId.replace(/^ca-/, "");
  return new Response(`google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}