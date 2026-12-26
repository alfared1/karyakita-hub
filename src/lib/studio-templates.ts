import { defaultWidgetConfig, type BiCalculatedField, type BiWidgetConfig, type BiWidgetType } from "@/lib/bi-engine";

export interface TemplateWidget {
  type: BiWidgetType;
  title: string;
  colSpan: number;
  config: BiWidgetConfig;
}
export interface TemplatePage {
  title: string;
  widgets: TemplateWidget[];
}

/** Harga resmi paket WebTech termurah (High-Converting Landing Page) — asumsi nilai per prospek aktif. */
export const PIPELINE_ASSUMPTION_IDR = 2_700_000;

export const PIPELINE_CALC_FIELD: BiCalculatedField = {
  id: "estimasiNilai",
  key: "estimasiNilai",
  label: "Estimasi Nilai (Rp)",
  expression: `IF(status == "Batal", 0, ${PIPELINE_ASSUMPTION_IDR})`,
  format: "currency",
};

const P = "LIVE_PROSPECTS";
const T = "LIVE_TASKS";

export function cbdoPipelineTemplate(): { title: string; description: string; pages: TemplatePage[] } {
  return {
    title: "Pipeline CBDO — Prospek & Progres Tim",
    description: "Ringkasan pipeline Prospek Klien dan progres Papan Tugas, ditarik langsung dari data Hub.",
    pages: [
      {
        title: "Ringkasan Pipeline",
        widgets: [
          { type: "SCORECARD", title: "Total Prospek", colSpan: 4, config: defaultWidgetConfig({ dataSourceKey: P, aggregation: "COUNT", style: { subtitle: "Prospek aktif di Hub" } as BiWidgetConfig["style"] }) },
          {
            type: "SCORECARD",
            title: "Estimasi Pipeline",
            colSpan: 4,
            config: defaultWidgetConfig({
              dataSourceKey: P,
              metricField: PIPELINE_CALC_FIELD.key,
              aggregation: "SUM",
              style: { numberFormat: "currency", subtitle: "Asumsi Rp2,7 jt (paket Landing Page) per prospek non-Batal" } as BiWidgetConfig["style"],
            }),
          },
          {
            type: "SCORECARD",
            title: "Prospek Deal",
            colSpan: 4,
            config: defaultWidgetConfig({ dataSourceKey: P, aggregation: "COUNT", filters: [{ field: "status", op: "eq", value: "Deal" }], style: { subtitle: "Tahap Deal" } as BiWidgetConfig["style"] }),
          },
          { type: "BAR", title: "Prospek per Status", colSpan: 8, config: defaultWidgetConfig({ dataSourceKey: P, dimensionField: "status", aggregation: "COUNT", style: { showDataLabels: true, showLegend: false } as BiWidgetConfig["style"] }) },
          { type: "DONUT", title: "Sumber Prospek", colSpan: 4, config: defaultWidgetConfig({ dataSourceKey: P, dimensionField: "sumber", aggregation: "COUNT", style: { palette: "emeraldAmber" } as BiWidgetConfig["style"] }) },
          { type: "TABLE", title: "Daftar Prospek", colSpan: 12, config: defaultWidgetConfig({ dataSourceKey: P, columns: ["namaUsaha", "kategori", "status", "sumber", "pic", "tanggalDibuat"] }) },
        ],
      },
      {
        title: "Progres Papan Tugas Tim",
        widgets: [
          { type: "SCORECARD", title: "Total Tugas", colSpan: 3, config: defaultWidgetConfig({ dataSourceKey: T, aggregation: "COUNT" }) },
          { type: "SCORECARD", title: "Tugas Selesai", colSpan: 3, config: defaultWidgetConfig({ dataSourceKey: T, aggregation: "COUNT", filters: [{ field: "status", op: "eq", value: "Selesai" }] }) },
          { type: "SCORECARD", title: "Menunggu Review", colSpan: 3, config: defaultWidgetConfig({ dataSourceKey: T, aggregation: "COUNT", filters: [{ field: "status", op: "eq", value: "Menunggu Review" }] }) },
          { type: "SCORECARD", title: "Terlambat", colSpan: 3, config: defaultWidgetConfig({ dataSourceKey: T, aggregation: "COUNT", filters: [{ field: "terlambat", op: "eq", value: "Ya" }], style: { palette: "emeraldAmber" } as BiWidgetConfig["style"] }) },
          { type: "BAR", title: "Distribusi Tugas per Divisi", colSpan: 8, config: defaultWidgetConfig({ dataSourceKey: T, dimensionField: "divisi", aggregation: "COUNT", style: { showDataLabels: true, showLegend: false } as BiWidgetConfig["style"] }) },
          { type: "DONUT", title: "Status Tugas", colSpan: 4, config: defaultWidgetConfig({ dataSourceKey: T, dimensionField: "status", aggregation: "COUNT" }) },
        ],
      },
    ],
  };
}
