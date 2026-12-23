"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { saveWeeklyMenu } from "@/app/actions/prospects";
import { MENU_MAX_BYTES, menuPrefix } from "@/lib/menu";
import { Button } from "@/components/ui/Button";

export function MenuUpload({ userId, hasMenu }: { userId: string; hasMenu: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onFile(file: File) {
    if (file.type !== "application/pdf") return setMessage({ ok: false, text: "El menú debe ser un PDF." });
    if (file.size > MENU_MAX_BYTES) return setMessage({ ok: false, text: "El PDF pesa más de 20 MB." });

    setMessage(null);
    setProgress(0);
    try {
      const blob = await upload(`${menuPrefix(userId)}menu-semanal.pdf`, file, {
        access: "public",
        contentType: "application/pdf",
        handleUploadUrl: "/api/menu",
        onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
      });
      const saved = await saveWeeklyMenu(blob.url, file.name);
      setMessage(saved.ok ? { ok: true, text: "Listo: tu página ya entrega este menú." } : { ok: false, text: saved.error });
    } catch {
      setMessage({ ok: false, text: "No se pudo subir el menú. Revisa tu conexión e intenta de nuevo." });
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 sm:items-end">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        aria-label="PDF del menú"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // picking the same file again must fire onChange
          if (file) void onFile(file);
        }}
      />
      <Button type="button" size="sm" disabled={progress !== null} onClick={() => inputRef.current?.click()}>
        {progress !== null ? `Subiendo… ${progress}%` : hasMenu ? "Subir menú nuevo" : "Subir menú"}
      </Button>
      <p role="status" className={`text-xs ${message?.ok ? "text-success" : "text-danger"}`}>
        {message?.text}
      </p>
    </div>
  );
}
