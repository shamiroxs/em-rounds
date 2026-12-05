import { thumbnailUrl } from "@/lib/thumbnails";

// Decorative thumbnail image (the title next to it already names the item).
export function Thumb({ path, className }: { path: string | null | undefined; className: string }) {
  const url = thumbnailUrl(path);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" loading="lazy" decoding="async" draggable={false} className={className} />;
}