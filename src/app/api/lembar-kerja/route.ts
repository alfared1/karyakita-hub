import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canUseFinanceSheetTemplate, SHEET_DIVISION_KEYS, type SheetDivision } from "@/lib/sheet-access";
import { createWorkbookFromDraft, guardSheet, json } from "@/lib/sheet-server";
import { buildSheetTemplate, SHEET_TEMPLATE_KINDS } from "@/lib/sheet-templates";

export const dynamic = "force-dynamic";

const schema = z.object({
  template: z.enum(SHEET_TEMPLATE_KINDS as [string, ...string[]]).default("blank"),
  division: z.enum(SHEET_DIVISION_KEYS as [string, ...string[]]).optional(),
});

const WIB = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });

export async function POST(req: NextRequest) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Template tidak dikenal." }, 400);
  const kind = parsed.data.template as "blank" | "cmo" | "cbdo" | "cfo";
  if (kind === "cfo" && !canUseFinanceSheetTemplate(g.user)) return json({ error: "Template Anggaran Proyek CFO khusus Super Admin & Admin Keuangan." }, 403);
  // Lembar Kerja Kosong berdivisi Keuangan juga hanya untuk Super Admin & Admin Keuangan.
  if (parsed.data.division === "KEUANGAN" && !canUseFinanceSheetTemplate(g.user)) return json({ error: "Divisi Keuangan khusus Super Admin & Admin Keuangan." }, 403);
  try {
    const members = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: [{ isCoFounder: "desc" }, { createdAt: "asc" }],
      select: { name: true, role: true, division: true, title: true },
    });
    const draft = buildSheetTemplate(kind, {
      creatorName: g.user.name || "Saya",
      members: members.map((m) => ({ name: m.name, role: m.role, division: m.division, title: m.title })),
      today: WIB.format(new Date()),
      division: parsed.data.division as SheetDivision | undefined,
    });
    const id = await createWorkbookFromDraft(g.user.id, draft);
    return json({ id }, 201);
  } catch (err) {
    console.error("[lembar-kerja] gagal membuat", err instanceof Error ? err.message : err);
    return json({ error: "Lembar Kerja gagal dibuat. Coba lagi." }, 500);
  }
}
