import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { BI_COL_SPANS, normalizeWidgetConfig, type BiWidgetConfig, type BiWidgetType } from "@/lib/bi-engine";
import { cbdoPipelineTemplate, PIPELINE_CALC_FIELD } from "@/lib/studio-templates";
import { readCalculatedFields } from "@/lib/bi-connectors";

export interface StudioWidget {
  id: string;
  type: BiWidgetType;
  title: string;
  colSpan: number;
  order: number;
  config: BiWidgetConfig;
}
export interface StudioPage {
  id: string;
  title: string;
  order: number;
  widgets: StudioWidget[];
}
export interface StudioReport {
  id: string;
  title: string;
  description: string | null;
  layoutMode: "SCROLL" | "SLIDE_16_9";
  updatedAt: string;
  author: { id: string; name: string };
  pages: StudioPage[];
}

const WIDGET_TYPES = ["SCORECARD", "BAR", "LINE", "DONUT", "TABLE", "TEXT"] as const;

export async function getStudioReport(id: string): Promise<StudioReport | null> {
  const r = await prisma.biReport.findFirst({
    where: { id, deletedAt: null },
    include: {
      author: { select: { id: true, name: true } },
      pages: { orderBy: { order: "asc" }, include: { widgets: { orderBy: { order: "asc" } } } },
    },
  });
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    layoutMode: r.layoutMode === "SLIDE_16_9" ? "SLIDE_16_9" : "SCROLL",
    updatedAt: r.updatedAt.toISOString(),
    author: r.author,
    pages: r.pages.map((p) => ({
      id: p.id,
      title: p.title,
      order: p.order,
      widgets: p.widgets.map((w) => ({
        id: w.id,
        type: (WIDGET_TYPES as readonly string[]).includes(w.type) ? (w.type as BiWidgetType) : "TEXT",
        title: w.title,
        colSpan: (BI_COL_SPANS as readonly number[]).includes(w.colSpan) ? w.colSpan : 6,
        order: w.order,
        config: normalizeWidgetConfig(w.configJson),
      })),
    })),
  };
}

const idSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{6,40}$/).optional();
const configSchema = z
  .unknown()
  .refine((v) => JSON.stringify(v ?? {}).length <= 20_000, "Konfigurasi widget terlalu besar.")
  .transform((v) => normalizeWidgetConfig(v));

export const saveReportSchema = z.object({
  title: z.string().trim().min(1, "Judul laporan wajib diisi.").max(120),
  description: z.string().trim().max(500).nullable().optional(),
  layoutMode: z.enum(["SCROLL", "SLIDE_16_9"]),
  pages: z
    .array(
      z.object({
        id: idSchema,
        title: z.string().trim().min(1).max(60),
        widgets: z
          .array(
            z.object({
              id: idSchema,
              type: z.enum(WIDGET_TYPES),
              title: z.string().trim().max(120),
              colSpan: z.number().int().refine((n) => (BI_COL_SPANS as readonly number[]).includes(n), "Lebar widget tidak valid."),
              config: configSchema,
            })
          )
          .max(40, "Maksimal 40 komponen per halaman."),
      })
    )
    .min(1, "Laporan minimal 1 halaman.")
    .max(20, "Maksimal 20 halaman."),
});
export type SaveReportInput = z.infer<typeof saveReportSchema>;

/** Simpan seluruh struktur laporan dalam 1 transaksi (halaman & widget diganti utuh). */
export async function saveStudioReport(id: string, input: SaveReportInput) {
  await prisma.$transaction(async (tx) => {
    await tx.biReport.update({
      where: { id },
      data: { title: input.title, description: input.description ?? null, layoutMode: input.layoutMode },
    });
    await tx.biReportPage.deleteMany({ where: { reportId: id } });
    for (const [pi, p] of input.pages.entries()) {
      const page = await tx.biReportPage.create({ data: { reportId: id, title: p.title, order: pi } });
      if (p.widgets.length) {
        await tx.biWidget.createMany({
          data: p.widgets.map((w, wi) => ({
            pageId: page.id,
            type: w.type,
            title: w.title || "Tanpa Judul",
            colSpan: w.colSpan,
            order: wi,
            configJson: w.config as object,
          })),
        });
      }
    }
  });
}

/** Buat laporan baru: kosong (1 halaman) atau dari Template Pipeline CBDO (2 halaman). */
export async function createStudioReport(authorId: string, template: "blank" | "cbdo"): Promise<string> {
  if (template === "cbdo") {
    const t = cbdoPipelineTemplate();
    return prisma.$transaction(async (tx) => {
      // Pastikan Metrik Rumus "Estimasi Nilai (Rp)" tersedia di sumber Prospek Klien (Live).
      const live = await tx.biDataSource.findFirst({ where: { type: "LIVE_PROSPECTS" } });
      const calcs = readCalculatedFields(live?.calculatedFieldsJson);
      if (!calcs.some((c) => c.key === PIPELINE_CALC_FIELD.key)) {
        const next = [...calcs, PIPELINE_CALC_FIELD];
        if (live) await tx.biDataSource.update({ where: { id: live.id }, data: { calculatedFieldsJson: next as object[] } });
        else
          await tx.biDataSource.create({
            data: { name: "Prospek Klien (Live)", type: "LIVE_PROSPECTS", schemaJson: [], calculatedFieldsJson: next as object[], createdById: authorId },
          });
      }
      const report = await tx.biReport.create({ data: { title: t.title, description: t.description, authorId } });
      for (const [pi, p] of t.pages.entries()) {
        const page = await tx.biReportPage.create({ data: { reportId: report.id, title: p.title, order: pi } });
        await tx.biWidget.createMany({
          data: p.widgets.map((w, wi) => ({ pageId: page.id, type: w.type, title: w.title, colSpan: w.colSpan, order: wi, configJson: w.config as object })),
        });
      }
      return report.id;
    });
  }
  const report = await prisma.biReport.create({
    data: { title: "Laporan Tanpa Judul", authorId, pages: { create: [{ title: "Halaman 1", order: 0 }] } },
  });
  return report.id;
}
