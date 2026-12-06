"use client";

import { toast } from "sonner";
import { Share2 } from "lucide-react";

interface ShareButtonProps {
  className?: string;
  iconOnly?: boolean;
}

export function ShareButton({ className, iconOnly = false }: ShareButtonProps) {
  async function share() {
    const url = window.location.origin;
    const data = {
      title: "EM ROUNDS with PK",
      text: "Emergency medicine education by Dr. Roshan PK",
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      // The user closed the share sheet, or clipboard access was denied.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label="Share EM ROUNDS"
      title="Share"
      className={className ?? "secondary-button btn-compact"}
    >
      <Share2 size={iconOnly ? 20 : 18} aria-hidden />
      {!iconOnly && " Share EM ROUNDS"}
    </button>
  );
}