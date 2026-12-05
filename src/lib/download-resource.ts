// Browser-only. Downloads a free resource the signed-in student may view.
//  - one file (PDF, or an image resource with a single image): saved exactly as it is
//  - several images: each image is fetched and packed into one ZIP in the browser
import { ZipBuilder } from "@/lib/zip";

type Plan =
  | { mode: "single"; url: string; filename: string }
  | { mode: "zip"; zipName: string; images: { id: string; name: string }[] };

function saveUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadResource(
  resourceId: string,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const res = await fetch(`/api/free-resources/${resourceId}/download`, { cache: "no-store" });
  if (res.status === 401) throw new Error("Please sign in again to download.");
  if (!res.ok) throw new Error("This resource cannot be downloaded right now.");
  const plan = (await res.json()) as Plan;

  if (plan.mode === "single") {
    saveUrl(plan.url, plan.filename);
    return;
  }

  const zip = new ZipBuilder();
  const total = plan.images.length;
  for (let i = 0; i < total; i++) {
    onProgress?.(i, total);
    const image = plan.images[i];
    // A fresh short-lived address for every image, so a slow connection never hits an expired link.
    const meta = await fetch(`/api/free-resources/${resourceId}/file?image=${encodeURIComponent(image.id)}`, { cache: "no-store" });
    if (!meta.ok) throw new Error("An image could not be downloaded. Please try again.");
    const { url } = (await meta.json()) as { url?: string };
    if (!url) throw new Error("An image could not be downloaded. Please try again.");
    const file = await fetch(url, { cache: "no-store" });
    if (!file.ok) throw new Error("An image could not be downloaded. Please try again.");
    zip.add(image.name, new Uint8Array(await file.arrayBuffer()));
  }
  onProgress?.(total, total);

  const objectUrl = URL.createObjectURL(zip.finish());
  saveUrl(objectUrl, plan.zipName);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}