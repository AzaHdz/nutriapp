import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { MENU_MAX_BYTES, menuPrefix } from "@/lib/menu";

/** Hands the browser a one-off token to upload the menu PDF straight to Vercel
 *  Blob: a Canva PDF can exceed the 4.5 MB a function accepts. The row is saved
 *  afterwards by `saveWeeklyMenu`. */
export async function POST(request: Request) {
  const { userId } = await requireUser();
  if (!(await prisma.formKey.findUnique({ where: { userId }, select: { id: true } }))) {
    return Response.json({ error: "Tu cuenta no tiene activado el formulario." }, { status: 403 });
  }

  try {
    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(menuPrefix(userId))) throw new Error("Ruta no permitida");
        return {
          allowedContentTypes: ["application/pdf"],
          maximumSizeInBytes: MENU_MAX_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    console.error("menu upload", error);
    return Response.json({ error: "No se pudo preparar la subida." }, { status: 400 });
  }
}
