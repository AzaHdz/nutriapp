"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";

/** Two-step delete: the first click only asks. */
export function ConfirmDelete({ label, action }: { label: string; action: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!asking) {
    return (
      <Button type="button" variant="ghost" size="sm" aria-label={label} onClick={() => setAsking(true)}>
        Eliminar
      </Button>
    );
  }
  return (
    <span className="inline-flex gap-1">
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pending}
        aria-label={`Confirmar: ${label}`}
        onClick={() => startTransition(action)}
      >
        {pending ? "Eliminando…" : "Sí, eliminar"}
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setAsking(false)}>
        No
      </Button>
    </span>
  );
}
