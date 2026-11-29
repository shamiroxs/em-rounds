"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { deleteResource, moveResource, setResourceStatus } from "@/app/admin/free-resources/actions";
import type { ContentStatus } from "@/lib/admin/validation";

type Option = { to: ContentStatus; label: string; title: string; body: string; destructive: boolean };

function optionsFor(status: ContentStatus): Option[] {
  if (status === "draft") {
    return [
      { to: "published", label: "Publish", title: "Publish this resource?", destructive: false,
        body: "Anyone will be able to view it, including visitors who are not signed in (when its course and subject are published)." },
      { to: "archived", label: "Archive", title: "Archive this resource?", destructive: true,
        body: "It will be hidden from everyone. You can restore it to a draft later." },
    ];
  }
  if (status === "published") {
    return [
      { to: "draft", label: "Unpublish", title: "Unpublish this resource?", destructive: true,
        body: "It disappears for visitors immediately. It becomes a draft you can publish again." },
      { to: "archived", label: "Archive", title: "Archive this resource?", destructive: true,
        body: "It will be hidden from everyone. You can restore it to a draft later." },
    ];
  }
  return [
    { to: "draft", label: "Restore to draft", title: "Restore this resource to a draft?", destructive: false,
      body: "It stays hidden from visitors until you publish it again." },
  ];
}

export function ResourceStatusControls({ resourceId, status }: { resourceId: string; status: ContentStatus }) {
  const router = useRouter();
  const [pending, setPending] = useState<Option | null>(null);
  const [busy, startTransition] = useTransition();

  function confirm() {
    if (!pending) return;
    const target = pending;
    startTransition(async () => {
      const result = await setResourceStatus(resourceId, target.to);
      if (result.ok) {
        toast.success(`${target.label} complete.`);
        router.refresh();
      } else {
        toast.error(result.error);
      }
      setPending(null);
    });
  }

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
        {optionsFor(status).map((o) => (
          <button key={o.to} type="button" className={o.to === "published" ? "primary-button" : "secondary-button"} disabled={busy} onClick={() => setPending(o)}>
            {o.label}
          </button>
        ))}
      </div>
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ""}
        description={pending?.body ?? ""}
        confirmLabel={pending?.label ?? "Confirm"}
        destructive={pending?.destructive ?? false}
        busy={busy}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}

export function DeleteResourceButton({
  resourceId,
  title,
  redirectTo,
  compact = false,
}: {
  resourceId: string;
  title: string;
  redirectTo?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deleteResource(resourceId);
      if (result.ok) {
        toast.success("Resource deleted.");
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      } else {
        toast.error(result.error);
      }
      setOpen(false);
    });
  }

  return (
    <>
      <button type="button" className={compact ? "secondary-button" : "primary-button admin-danger"} disabled={busy} onClick={() => setOpen(true)}>
        Delete
      </button>
      <ConfirmDialog
        open={open}
        title="Delete this draft resource?"
        description={`"${title}" and its uploaded file will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

export function ResourceReorderButtons({
  id,
  title,
  isFirst,
  isLast,
}: {
  id: string;
  title: string;
  isFirst: boolean;
  isLast: boolean;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const small = { width: "2.25rem", height: "2.25rem" } as const;

  function move(direction: "up" | "down") {
    startTransition(async () => {
      const result = await moveResource(id, direction);
      if (!result.ok) toast.error(result.error);
      router.refresh();
    });
  }

  return (
    <div style={{ display: "flex", gap: "0.35rem" }}>
      <button type="button" className="admin-icon-btn" style={small} aria-label={`Move ${title} up`} disabled={busy || isFirst} onClick={() => move("up")}>
        <ChevronUp size={18} aria-hidden />
      </button>
      <button type="button" className="admin-icon-btn" style={small} aria-label={`Move ${title} down`} disabled={busy || isLast} onClick={() => move("down")}>
        <ChevronDown size={18} aria-hidden />
      </button>
    </div>
  );
}