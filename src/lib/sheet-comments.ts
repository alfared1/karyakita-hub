import "server-only";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appBaseUrl, createMailTransport, escapeHtml, isValidClaimedEmail, readSmtpConfig } from "@/lib/mail";
import { getWorkbookPermission } from "@/lib/sheet-access";

export interface SheetCommentDto {
  id: string;
  tabId: string;
  cellKey: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  authorId: string;
  authorName: string;
  avatarColor: string;
}

export const COMMENT_MAX = 2000;
const MAX_COMMENTS_PER_WORKBOOK = 5000;

export function toCommentDto(c: { id: string; tabId: string; cellKey: string; body: string; resolved: boolean; createdAt: Date; authorId: string; author: { name: string; avatarColor: string } }): SheetCommentDto {
  return { id: c.id, tabId: c.tabId, cellKey: c.cellKey, body: c.body, resolved: c.resolved, createdAt: c.createdAt.toISOString(), authorId: c.authorId, authorName: c.author.name, avatarColor: c.author.avatarColor };
}

export const COMMENT_SELECT = { id: true, tabId: true, cellKey: true, body: true, resolved: true, createdAt: true, authorId: true, author: { select: { name: true, avatarColor: true } } } as const;

export async function commentCount(workbookId: string) {
  return prisma.sheetCellComment.count({ where: { workbookId } });
}
export const commentLimitReached = async (workbookId: string) => (await commentCount(workbookId)) >= MAX_COMMENTS_PER_WORKBOOK;

/** Nama yang disebut dengan @Nama (huruf/angka, tanpa spasi). */
export function extractMentions(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(/(^|[^\p{L}\p{N}_])@([\p{L}][\p{L}\p{N}._-]{0,39})/gu)) out.add(m[2].toLowerCase());
  return [...out];
}

/**
 * Email @mention (fail-safe): hanya anggota tim (Co-Founder aktif) yang disebut, emailnya sudah diklaim,
 * DAN berhak melihat workbook — isi Lembar Kerja terbatas tidak pernah bocor lewat email.
 * Tidak pernah melempar error; tanpa SMTP komentar tetap tersimpan.
 */
export async function sendMentionEmails(input: {
  workbook: { id: string; title: string; ownerId: string; accessMode: string; allowedRoles: string[] };
  tabName: string;
  cellKey: string;
  body: string;
  author: { id: string; name: string };
}): Promise<{ sent: number; reason?: string }> {
  try {
    const names = extractMentions(input.body);
    if (!names.length) return { sent: 0, reason: "no_mentions" };
    const config = readSmtpConfig();
    if (!config) {
      console.warn("[Mail] SMTP belum dikonfigurasi. Email @mention Lembar Kerja dilewati.");
      return { sent: 0, reason: "smtp_not_configured" };
    }
    let pool = await prisma.user.findMany({ where: { isActive: true, isCoFounder: true }, select: { id: true, name: true, email: true, isActive: true, role: true } });
    if (!pool.length) pool = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, email: true, isActive: true, role: true } });
    const targets = pool.filter(
      (u) => u.id !== input.author.id && names.includes(u.name.trim().toLowerCase()) && isValidClaimedEmail(u) && getWorkbookPermission({ id: u.id, role: u.role as Role }, input.workbook) !== "NONE"
    );
    if (!targets.length) return { sent: 0, reason: "no_recipients" };
    const url = `${appBaseUrl()}/lembar-kerja/${encodeURIComponent(input.workbook.id)}`;
    const excerpt = input.body.length > 280 ? `${input.body.slice(0, 277)}…` : input.body;
    const where = `${input.tabName} · sel ${input.cellKey}`;
    const subject = `${input.author.name} menyebut Anda di Lembar Kerja "${input.workbook.title}"`.slice(0, 180);
    const text = `${input.author.name} menyebut Anda dalam komentar Lembar Kerja "${input.workbook.title}" (${where}):\n\n"${excerpt}"\n\nBuka Lembar Kerja: ${url}\n\nKaryaKita Hub`;
    const html = `<!doctype html><html><body style="margin:0;background:#F8FAF9;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111C18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2EAE6;border-radius:16px">
<tr><td style="padding:20px 24px;border-bottom:1px solid #E2EAE6"><span style="display:inline-block;background:#EEF5F2;color:#0F4C3A;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600">Komentar Lembar Kerja</span></td></tr>
<tr><td style="padding:20px 24px">
<p style="margin:0 0 8px;font-size:15px"><strong>${escapeHtml(input.author.name)}</strong> menyebut Anda di <strong>${escapeHtml(input.workbook.title)}</strong></p>
<p style="margin:0 0 14px;font-size:13px;color:#4A5D56">${escapeHtml(where)}</p>
<blockquote style="margin:0 0 18px;padding:12px 14px;background:#F8FAF9;border-left:3px solid #B45309;border-radius:8px;font-size:14px;line-height:1.5;white-space:pre-wrap">${escapeHtml(excerpt)}</blockquote>
<a href="${escapeHtml(url)}" style="display:inline-block;background:#0F4C3A;color:#FFFFFF;text-decoration:none;border-radius:999px;padding:11px 20px;font-size:14px;font-weight:600">Buka Lembar Kerja</a>
</td></tr></table>
<p style="font-size:12px;color:#4A5D56;margin:14px 0 0">KaryaKita Hub</p>
</td></tr></table></body></html>`;
    const recipients = [...new Set(targets.map((u) => u.email!.trim().toLowerCase()))];
    const transporter = createMailTransport(config);
    const single = recipients.length === 1;
    await transporter.sendMail({ from: { name: config.fromName, address: config.user }, to: single ? recipients[0] : config.user, ...(single ? {} : { bcc: recipients }), subject, text, html });
    console.info(`[Mail] Email @mention Lembar Kerja terkirim ke ${recipients.length} penerima.`);
    return { sent: recipients.length };
  } catch (err) {
    console.error(`[Mail] Gagal mengirim email @mention: ${err instanceof Error ? err.message : String(err)}`);
    return { sent: 0, reason: "send_failed" };
  }
}
