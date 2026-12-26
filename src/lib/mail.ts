/**
 * Notifikasi email "Tugas Baru" lewat Gmail SMTP (nodemailer + Google App Password).
 *
 * Hanya untuk server (Node.js runtime) — jangan diimpor dari Client Component.
 * Seluruh fungsi publik di sini tidak pernah melempar error: kegagalan email
 * cukup dicatat di log agar penyimpanan tugas tidak pernah ikut gagal.
 */
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

const ALL_TEAM = "ALL_TEAM";
const DEFAULT_APP_URL = "https://karyakita-hub.vercel.app";
const DESCRIPTION_LIMIT = 280;

export type MailResult = { sent: boolean; reason?: string; recipients?: number };

export interface TaskMailInput {
  id: string;
  title: string;
  description?: string | null;
  assignScope: string;
  assigneeId: string | null;
  dueDate: Date | string;
  createdById?: string | null;
  createdByName?: string | null;
  sprint?: { title: string } | null;
  assignee?: { name: string; fullName?: string | null; division?: string | null } | null;
}

// ── Konfigurasi ─────────────────────────────────────────────────────────────────

export interface SmtpConfig {
  user: string;
  pass: string;
  fromName: string;
  host: string;
  port: number;
  secure: boolean;
}

/** Membaca kredensial SMTP. App Password Gmail boleh ditempel dengan spasi (otomatis dibuang). */
export function readSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = (process.env.SMTP_PASS ?? "").replace(/\s+/g, "");
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  return {
    user,
    pass,
    fromName: process.env.SMTP_FROM_NAME?.trim() || "KaryaKita Hub",
    // Default Gmail. SMTP_HOST/SMTP_PORT/SMTP_SECURE opsional (mis. server SMTP uji lokal).
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE !== "false" : port === 465,
  };
}

export function appBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, "");
}

// ── Validasi & sanitasi ─────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const PLACEHOLDER_RE = /(@placeholder|@example\.(com|org|net)|@karyakita\.local|unclaimed|no-?reply@|@localhost)/i;

/**
 * Email anggota dianggap sudah diklaim bila terisi, berformat valid, bukan alamat contoh/placeholder,
 * dan akunnya aktif. (Di Hub, slot anggota diklaim saat email diisi lewat login Google.)
 */
export function isValidClaimedEmail(user: { email?: string | null; isActive?: boolean | null } | null | undefined): boolean {
  if (!user || user.isActive === false) return false;
  const email = typeof user.email === "string" ? user.email.trim() : "";
  if (!email || email.length > 254) return false;
  if (!EMAIL_RE.test(email)) return false;
  return !PLACEHOLDER_RE.test(email);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ── Penerima ────────────────────────────────────────────────────────────────────

/**
 * Penerima email tugas baru:
 * - Tugas 1 anggota → email anggota tersebut.
 * - Tugas Seluruh Tim → semua anggota aktif yang emailnya sudah diklaim.
 * Huruf kecil, tanpa duplikat, dan pembuat tugas selalu dikecualikan.
 */
export async function resolveTaskNotificationRecipients(task: Pick<TaskMailInput, "assignScope" | "assigneeId">, creatorId?: string | null) {
  const allTeam = task.assignScope === ALL_TEAM || !task.assigneeId;
  const candidates = allTeam
    ? await prisma.user.findMany({ where: { isActive: true, email: { not: null } }, select: { email: true, isActive: true } })
    : await prisma.user.findMany({ where: { id: task.assigneeId! }, select: { email: true, isActive: true } });

  const creator = creatorId ? await prisma.user.findUnique({ where: { id: creatorId }, select: { email: true } }) : null;
  const creatorEmail = creator?.email?.trim().toLowerCase() ?? null;

  const unique = new Set<string>();
  for (const u of candidates) {
    if (!isValidClaimedEmail(u)) continue;
    const email = u.email!.trim().toLowerCase();
    if (email !== creatorEmail) unique.add(email);
  }
  return [...unique];
}

// ── Template ────────────────────────────────────────────────────────────────────

function formatDueDate(due: Date | string) {
  // Tenggat disimpan sebagai tanggal (00.00 UTC) → tampilkan tanggalnya apa adanya.
  const d = typeof due === "string" ? new Date(due) : due;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

function truncate(text: string, limit: number) {
  const clean = text.trim();
  if (clean.length <= limit) return clean;
  return clean.slice(0, limit).replace(/\s+\S*$/, "").trimEnd() + "…";
}

export interface TaskEmailContent {
  subject: string;
  html: string;
  text: string;
}

export function buildTaskCreatedEmail(task: TaskMailInput, creatorName: string, appUrl = appBaseUrl()): TaskEmailContent {
  const allTeam = task.assignScope === ALL_TEAM || !task.assigneeId;
  const target = allTeam
    ? "Seluruh Tim"
    : [task.assignee?.fullName || task.assignee?.name, task.assignee?.division].filter(Boolean).join(" · ") || "Anggota tim";
  const schedule = [task.sprint?.title, `Tenggat ${formatDueDate(task.dueDate)}`].filter(Boolean).join(" · ");
  const description = task.description ? truncate(task.description, DESCRIPTION_LIMIT) : "";
  const link = `${appUrl}/tugas?taskId=${encodeURIComponent(task.id)}`;
  const footer = "Notifikasi otomatis dari KaryaKita Hub · Karya Cerdas untuk Pertumbuhan Bersama.";
  const subject = `[KaryaKita Hub] Tugas Baru: ${task.title.replace(/[\r\n]+/g, " ").trim()}`;

  const rows: Array<[string, string]> = [
    ["Target", target],
    ["Dibuat oleh", creatorName],
    ["Jadwal / Sprint", schedule],
  ];

  const rowHtml = rows
    .map(
      ([label, value]) => `<tr>
                  <td style="padding:8px 0;width:132px;vertical-align:top;font-size:13px;color:#64748B;">${escapeHtml(label)}</td>
                  <td style="padding:8px 0;vertical-align:top;font-size:14px;font-weight:600;color:#0F172A;">${escapeHtml(value)}</td>
                </tr>`
    )
    .join("");

  const descriptionHtml = description
    ? `<tr>
              <td style="padding:20px 28px 0 28px;">
                <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;">Deskripsi</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(description).replace(/\r?\n/g, "<br>")}</p>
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
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F8FAF9;">Tugas baru untuk ${escapeHtml(target)}: ${escapeHtml(task.title)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAF9;">
    <tr>
      <td align="center" style="padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;">
          <tr>
            <td style="padding:24px 28px 0 28px;">
              <p style="margin:0;font-size:16px;font-weight:800;letter-spacing:-0.01em;color:#0F4C3A;">KaryaKita Hub</p>
              <p style="margin:4px 0 0 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;">Notifikasi Tugas Baru</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 0 28px;">
              <h1 style="margin:0;font-size:21px;line-height:1.35;font-weight:700;color:#0F172A;">${escapeHtml(task.title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px 0 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;">
                ${rowHtml}
              </table>
            </td>
          </tr>
          ${descriptionHtml}
          <tr>
            <td style="padding:24px 28px 28px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="border-radius:12px;background:#0F4C3A;">
                    <a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Buka Tugas di KaryaKita Hub</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <p style="max-width:560px;margin:16px auto 0 auto;font-size:12px;line-height:1.5;color:#64748B;">${escapeHtml(footer)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "KaryaKita Hub — Notifikasi Tugas Baru",
    "",
    task.title,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(description ? ["", "Deskripsi:", description] : []),
    "",
    `Buka tugas: ${link}`,
    "",
    footer,
  ].join("\n");

  return { subject, html, text };
}

// ── Pengiriman ──────────────────────────────────────────────────────────────────

/** Transporter Gmail SMTP bersama (dipakai notifikasi tugas baru & pengingat tenggat). */
export function createMailTransport(config: SmtpConfig) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
}

/**
 * Kirim email "Tugas Baru" ke penerima yang berhak. Tidak pernah melempar error.
 * 1 penerima → `to`; lebih dari 1 → satu transaksi SMTP dengan `bcc` (alamat antar-anggota tidak terlihat).
 */
export async function sendTaskCreatedNotification({ task, creatorName }: { task: TaskMailInput; creatorName?: string | null }): Promise<MailResult> {
  try {
    const config = readSmtpConfig();
    if (!config) {
      console.warn("[Mail] SMTP_USER atau SMTP_PASS belum dikonfigurasi. Notifikasi dilewati.");
      return { sent: false, reason: "smtp_not_configured" };
    }

    const recipients = await resolveTaskNotificationRecipients(task, task.createdById);
    if (recipients.length === 0) return { sent: false, reason: "no_recipients", recipients: 0 };

    const content = buildTaskCreatedEmail(task, creatorName?.trim() || task.createdByName?.trim() || "Tim KaryaKita");
    const transporter = createMailTransport(config);

    const single = recipients.length === 1;
    await transporter.sendMail({
      from: { name: config.fromName, address: config.user },
      to: single ? recipients[0] : config.user,
      ...(single ? {} : { bcc: recipients }),
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    console.info(`[Mail] Notifikasi tugas ${task.id} terkirim ke ${recipients.length} penerima.`);
    return { sent: true, recipients: recipients.length };
  } catch (err) {
    // Jangan mencetak objek error utuh: bisa memuat konfigurasi transport.
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Mail] Gagal mengirim notifikasi tugas ${task.id}: ${message}`);
    return { sent: false, reason: "send_failed" };
  }
}
