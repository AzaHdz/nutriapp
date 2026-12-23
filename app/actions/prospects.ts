"use server";

import { revalidatePath } from "next/cache";
import { del, head } from "@vercel/blob";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { menuPrefix } from "@/lib/menu";
import { STATUSES } from "@/lib/prospects";

const StatusInput = z.object({ prospectId: z.string().min(1), status: z.enum(STATUSES) });

export async function setProspectStatus(formData: FormData) {
  const { userId } = await requireUser();
  const parsed = StatusInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Datos inválidos");

  const r = await prisma.prospect.updateMany({
    where: { id: parsed.data.prospectId, userId },
    data: { status: parsed.data.status },
  });
  if (r.count === 0) throw new Error("Prospecto no encontrado");
  revalidatePath("/prospectos");
}

/** Also how a person's request to be removed is honored. */
export async function deleteProspect(prospectId: string) {
  const { userId } = await requireUser();
  await prisma.prospect.deleteMany({ where: { id: prospectId, userId } });
  revalidatePath("/prospectos");
}

/** Records a PDF the browser just uploaded. The URL comes from the client, so the
 *  blob is looked up in our store and must sit in this user's folder. */
export async function saveWeeklyMenu(url: string, fileName: string) {
  const { userId } = await requireUser();
  try {
    const blob = await head(url);
    if (!blob.pathname.startsWith(menuPrefix(userId))) throw new Error("Ruta ajena");
    await prisma.weeklyMenu.create({
      data: { userId, url: blob.url, fileName: fileName.slice(0, 200) || "menu.pdf" },
    });
  } catch (error) {
    console.error("saveWeeklyMenu", error);
    return { ok: false as const, error: "El archivo subió, pero no se pudo guardar. Intenta de nuevo." };
  }
  revalidatePath("/prospectos");
  return { ok: true as const };
}

/** Removes a menu uploaded by mistake; the previous one becomes current again. */
export async function deleteWeeklyMenu(menuId: string) {
  const { userId } = await requireUser();
  const menu = await prisma.weeklyMenu.findFirst({ where: { id: menuId, userId } });
  if (!menu) return;
  await prisma.weeklyMenu.delete({ where: { id: menu.id } });
  // The row is what counts; a leftover file is harmless.
  await del(menu.url).catch((error) => console.error("deleteWeeklyMenu", error));
  revalidatePath("/prospectos");
}
