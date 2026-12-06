"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export function BackButton({
  fallbackHref = "/home",
  label = "Back",
}: {
  fallbackHref?: string;
  label?: string;
}) {
  const router = useRouter();

  function goBack() {
    router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className="text-link breadcrumb"
      style={{
        background: "none",
        border: 0,
        padding: 0,
        cursor: "pointer",
      }}
    >
      <ChevronLeft size={16} aria-hidden />
      {label}
    </button>
  );
}