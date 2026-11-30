"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { deleteQuestion } from "@/app/admin/questions/actions";

export function DeleteQuestionButton({ questionId, label }: { questionId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        const result = await deleteQuestion(questionId);
        if (result.ok) {
          toast.success("Question deleted.");
          router.push(result.redirectTo);
          router.refresh();
        } else {
          toast.error(result.error);
          setOpen(false);
        }
      } catch {
        toast.error("Could not delete the question. Please try again.");
        setOpen(false);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        className="secondary-button"
        style={{ color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
        onClick={() => setOpen(true)}
      >
        Delete this question
      </button>
      <ConfirmDialog
        open={open}
        title="Delete this question permanently?"
        description={
          <>
            {label} and all of its drafts, answer options and explanation will be permanently
            deleted. This cannot be undone.
          </>
        }
        confirmLabel="Delete permanently"
        destructive
        busy={busy}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}