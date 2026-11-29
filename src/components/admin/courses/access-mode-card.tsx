"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { setCourseAccessMode } from "@/app/admin/courses/access-actions";

export function AccessModeCard({
  courseId,
  initialMode,
}: {
  courseId: string;
  initialMode: "free" | "paid";
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"free" | "paid">(initialMode);
  const [busy, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await setCourseAccessMode(courseId, mode);
      if (result.ok) {
        toast.success("Access mode saved.");
        router.refresh();
      } else {
        toast.error(result.error);
        setMode(initialMode);
      }
    });
  }

  return (
    <div>
      <label className="field-label" htmlFor="access-mode">Who can open this course&apos;s resources?</label>
      <select
        id="access-mode"
        className="field-input"
        value={mode}
        onChange={(e) => setMode(e.target.value as "free" | "paid")}
        disabled={busy}
        style={{ maxWidth: "24rem" }}
      >
        <option value="paid">Paid access (lifetime purchase required)</option>
        <option value="free">Free access (anyone can view free resources)</option>
      </select>
      <p className="field-hint">
        Free access applies to the resources added below. Lectures, topics and the question bank keep
        their normal lifetime-access rules.
      </p>
      <button type="button" className="primary-button" style={{ marginTop: "0.8rem" }} disabled={busy || mode === initialMode} onClick={save}>
        {busy ? "Saving…" : "Save access mode"}
      </button>
    </div>
  );
}