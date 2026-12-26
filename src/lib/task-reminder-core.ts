/**
 * Logika murni pengingat tenggat tugas (H-1 & -5 jam): normalisasi tenggat WIB, penentuan jendela
 * pengingat, dan template email. Tanpa akses database/SMTP agar mudah diuji.
 */
const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const HOUR_MS = 3_600_000;
export const REMINDER_24H_MS = 24 * HOUR_MS;
export const REMINDER_5H_MS = 5 * HOUR_MS;
/** WIB = UTC+7 (tanpa musim panas). */
const WIB_OFFSET_MS = 7 * HOUR_MS;

export type ReminderStage = "24H" | "5H";

/**
 * Tenggat efektif. Tenggat di Hub disimpan sebagai tanggal saja (00.00 UTC), artinya "sampai akhir hari
 * itu" → dinormalisasi ke 23.59 WIB pada tanggal yang sama. Nilai yang memuat jam tertentu dipakai apa adanya.
 */
export function effectiveDeadline(due: Date): Date {
  const isDateOnly =
    due.getUTCHours() === 0 && due.getUTCMinutes() === 0 && due.getUTCSeconds() === 0 && due.getUTCMilliseconds() === 0;
  if (!isDateOnly) return due;
  return new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate(), 23, 59) - WIB_OFFSET_MS);
}

/**
 * Pengingat yang jatuh tempo saat ini, atau null.
 * - Sisa ≤ 24 jam dan > 5 jam → H-1 (bila belum terkirim).
 * - Sisa ≤ 5 jam dan > 0     → -5 jam (bila belum terkirim). H-1 yang terlewat tidak dikirim susulan.
 */
export function dueReminderStage(
  deadline: Date,
  now: Date,
  flags: { reminder24hSentAt: Date | null; reminder5hSentAt: Date | null }
): ReminderStage | null {
  const remaining = deadline.getTime() - now.getTime();
  if (remaining <= 0) return null;
  if (remaining <= REMINDER_5H_MS) return flags.reminder5hSentAt ? null : "5H";
  if (remaining <= REMINDER_24H_MS) return flags.reminder24hSentAt ? null : "24H";
  return null;
}

const WIB_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
const WIB_DATE_LONG = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const WIB_HM = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "Senin, 28 Desember 2026 · 23:59 WIB" */
export function formatDeadlineWib(deadline: Date): string {
  return `${WIB_DATE_LONG.format(deadline)} · ${WIB_HM.format(deadline)} WIB`;
}

/** "2026-12-26 21:30:05 WIB" */
export function formatTimestampWib(at: Date = new Date()): string {
  const ymd = WIB_YMD.format(at);
  const hms = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(at);
  return `${ymd} ${hms} WIB`;
}

/** true bila tenggat jatuh pada tanggal WIB yang sama dengan `now`. */
export function isDeadlineToday(deadline: Date, now: Date): boolean {
  return WIB_YMD.format(deadline) === WIB_YMD.format(now);
}

export interface ReminderEmailInput {
  id: string;
  title: string;
  description?: string | null;
  division: string;
  statusLabel: string;
  deadline: Date;
}

export interface ReminderEmailContent {
  subject: string;
  html: string;
  text: string;
}

const SUMMARY_LIMIT = 220;

function summarize(text: string | null | undefined): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= SUMMARY_LIMIT) return clean;
  return clean.slice(0, SUMMARY_LIMIT).replace(/\s+\S*$/, "").trimEnd() + "…";
}

const STAGE_THEME: Record<ReminderStage, { accent: string; soft: string; badge: string; kicker: string; cta: string }> = {
  "24H": {
    accent: "#0F4C3A",
    soft: "#EEF5F2",
    badge: "Pengingat H-1 · Tersisa ±24 Jam",
    kicker: "Pengingat Tenggat",
    cta: "Buka Tugas di KaryaKita Hub",
  },
  "5H": {
    accent: "#B45309",
    soft: "#FEF3E2",
    badge: "Prioritas Mendesak · Tersisa ≤ 5 Jam",
    kicker: "Pengingat Mendesak",
    cta: "Selesaikan & Unggah Bukti Sekarang",
  },
};

export function buildReminderEmail(
  stage: ReminderStage,
  task: ReminderEmailInput,
  appUrl: string,
  now: Date = new Date()
): ReminderEmailContent {
  const theme = STAGE_THEME[stage];
  const title = task.title.replace(/[\r\n]+/g, " ").trim();
  const subject =
    stage === "24H"
      ? `[Pengingat H-1] Tenggat ${isDeadlineToday(task.deadline, now) ? "Hari Ini" : "Besok"}: ${title}`
      : `[Mendesak -5 Jam] Tenggat Segera Tiba: ${title}`;
  const deadlineText = formatDeadlineWib(task.deadline);
  const summary = summarize(task.description);
  const link = `${appUrl.replace(/\/+$/, "")}/tugas?taskId=${encodeURIComponent(task.id)}`;
  const footer = "Pengingat otomatis dari KaryaKita Hub · Karya Cerdas untuk Pertumbuhan Bersama.";
  const lead =
    stage === "24H"
      ? "Tenggat tugas ini tinggal sekitar 24 jam lagi. Pastikan hasilnya siap dikumpulkan tepat waktu."
      : "Tenggat tugas ini tinggal kurang dari 5 jam. Segera selesaikan dan unggah bukti hasil kerja di Hub.";

  const rows: Array<[string, string]> = [
    ["Divisi", task.division],
    ["Tenggat", deadlineText],
    ["Status", task.statusLabel],
  ];
  const rowHtml = rows
    .map(
      ([label, value]) => `<tr>
                  <td style="padding:8px 0;width:96px;vertical-align:top;font-size:13px;color:#4A5D56;">${escapeHtml(label)}</td>
                  <td style="padding:8px 0;vertical-align:top;font-size:14px;font-weight:600;color:#111C18;">${escapeHtml(value)}</td>
                </tr>`
    )
    .join("");
  const summaryHtml = summary
    ? `<tr>
            <td style="padding:16px 28px 0 28px;">
              <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4A5D56;">Ringkasan</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(summary)}</p>
            </td>
          </tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F8FAF9;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F8FAF9;">${escapeHtml(theme.badge)} — ${escapeHtml(title)} · ${escapeHtml(deadlineText)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAF9;">
    <tr>
      <td align="center" style="padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2EAE6;border-top:4px solid ${theme.accent};border-radius:16px;">
          <tr>
            <td style="padding:24px 28px 0 28px;">
              <p style="margin:0;font-size:16px;font-weight:800;letter-spacing:-0.01em;color:#0F4C3A;">KaryaKita Hub</p>
              <p style="margin:4px 0 0 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4A5D56;">${escapeHtml(theme.kicker)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 0 28px;">
              <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${theme.soft};color:${theme.accent};font-size:12.5px;font-weight:700;">${escapeHtml(theme.badge)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px 0 28px;">
              <h1 style="margin:0;font-size:21px;line-height:1.35;font-weight:700;color:#111C18;">${escapeHtml(title)}</h1>
              <p style="margin:8px 0 0 0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(lead)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px 0 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E2EAE6;border-bottom:1px solid #E2EAE6;">
                ${rowHtml}
              </table>
            </td>
          </tr>
          ${summaryHtml}
          <tr>
            <td style="padding:24px 28px 28px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="border-radius:12px;background:${theme.accent};">
                    <a href="${escapeHtml(link)}" style="display:inline-block;padding:13px 22px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">${escapeHtml(theme.cta)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <p style="max-width:560px;margin:16px auto 0 auto;font-size:12px;line-height:1.5;color:#4A5D56;">${escapeHtml(footer)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `KaryaKita Hub — ${theme.kicker}`,
    theme.badge,
    "",
    title,
    lead,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(summary ? ["", `Ringkasan: ${summary}`] : []),
    "",
    `${theme.cta}: ${link}`,
    "",
    footer,
  ].join("\n");

  return { subject, html, text };
}
