"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { StethoscopeLoader } from "@/components/stethoscope-loader";

// A normal <a> (full page load) that shows the stethoscope loader while the next page loads.
export function HardLink({ onClick, ...rest }: ComponentProps<"a">) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Back/forward cache can restore this page with the overlay still showing.
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <>
      <a
        {...rest}
        onClick={(event) => {
          onClick?.(event);
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.currentTarget.target === "_blank"
          ) {
            return; // new tab / modified click: leave this page alone
          }
          setBusy(true);
        }}
      />
      {busy &&
        createPortal(
          <div className="steth-overlay">
            <StethoscopeLoader fullscreen />
          </div>,
          document.body,
        )}
    </>
  );
}