import { NextRequest } from "next/server";
import { AcademyAccessLevel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toEmbedUrl } from "@/lib/academy";
import { publicJson, requireAcademyApiKey } from "@/lib/academy-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/academy/materials[?access=full]
 * Hanya dipanggil server website publik (header x-academy-api-key).
 * access=full dikirim website SETELAH cookie peserta terverifikasi.
 */
export async function GET(req: NextRequest) {
  const denied = requireAcademyApiKey(req);
  if (denied) return denied;

  const full = req.nextUrl.searchParams.get("access") === "full";
  const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];
  const [prompts, videos] = await Promise.all([
    prisma.academyPrompt.findMany({ where: { isPublished: true }, orderBy: order }),
    prisma.academyVideo.findMany({ where: { isPublished: true }, orderBy: order }),
  ]);

  return publicJson({
    access: full ? "full" : "guest",
    prompts: prompts.map((p) => {
      const locked = p.accessLevel === AcademyAccessLevel.LOCKED && !full;
      return {
        id: p.id,
        title: p.title,
        category: p.category,
        summary: p.summary,
        accessLevel: p.accessLevel,
        sortOrder: p.sortOrder,
        locked,
        promptText: locked ? null : p.promptText,
      };
    }),
    videos: videos.map((v) => {
      const locked = v.accessLevel === AcademyAccessLevel.LOCKED && !full;
      return {
        id: v.id,
        title: v.title,
        description: v.description,
        durationLabel: v.durationLabel,
        accessLevel: v.accessLevel,
        sortOrder: v.sortOrder,
        locked,
        videoUrl: locked ? null : v.videoUrl || null,
        embedUrl: locked ? null : toEmbedUrl(v.videoUrl),
        pdfModuleUrl: locked ? null : v.pdfModuleUrl,
      };
    }),
  });
}
