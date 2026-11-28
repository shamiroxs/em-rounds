"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { toggleBookmark } from "@/app/(student)/qbank/actions";

export function BookmarkButton({
  questionId,
  initial,
  withLabel = false,
}: {
  questionId: string;
  initial: boolean;
  withLabel?: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next); // show the change immediately, undo it if the server refuses
    startTransition(async () => {
      try {
        const result = await toggleBookmark(questionId, next);
        if (result.ok) {
          setOn(result.bookmarked);
          toast.success(result.bookmarked ? "Bookmarked." : "Bookmark removed.");
        } else {
          setOn(!next);
          toast.error(result.error);
        }
      } catch {
        setOn(!next);
        toast.error("Could not update the bookmark. Check your connection and try again.");
      }
    });
  }

  const Icon = on ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      className="qb-icon-button"
      aria-pressed={on}
      aria-label={on ? "Remove bookmark" : "Bookmark this question"}
      title={on ? "Remove bookmark" : "Bookmark this question"}
      disabled={pending}
      onClick={toggle}
    >
      <Icon size={20} aria-hidden />
      {withLabel && <span>{on ? "Bookmarked" : "Bookmark"}</span>}
    </button>
  );
}