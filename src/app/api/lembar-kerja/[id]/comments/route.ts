import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageWorkbook, getWorkbookPermission } from "@/lib/sheet-access";
import { COMMENT_MAX, COMMENT_SELECT, commentLimitReached, sendMentionEmails, toCommentDto } from "@/lib/sheet-comments";
import { parseCellKey } from "@/lib/sheet-formula";
import { guardSheet, json, type SheetUser } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

const idRe = /^[A-Za-z0-9_-]{6,40}$/;
const cellRe = /^[A-Z]{1,3}\d{1,5}$/;
const postSchema = z.object({
  tabId: z.string().regex(idRe),
  cellKey: z.string().regex(cellRe),
  body: z.string().trim().min(1, "Komentar tidak boleh kosong.").max(COMMENT_MAX, `Komentar maksimal ${COMMENT_MAX} karakter.`),
});
const patchSchema = z.object({ tabId: z.string().regex(idRe), cellKey: z.string().regex(cellRe), resolved: z.boolean() });
const deleteSchema = z.object({ commentId: z.string().regex(idRe) });

async function loadWb(user: SheetUser, id: string) {
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { id: true, title: true, ownerId: true, accessMode: true, allowedRoles: true, division: true, deletedAt: true, archivedAt: true } });
  if (!wb) return { ok: false as const, res: json({ error: "Lembar Kerja tidak ditemukan." }, 404) };
  const perm = getWorkbookPermission(user, wb);
  if (perm === "NONE") return { ok: false as const, res: json({ error: "Lembar Kerja ini terbatas untuk role tertentu." }, 403) };
  if (wb.deletedAt) return { ok: false as const, res: json({ error: "Lembar Kerja ini berada di Sampah.", trashed: true }, 410) };
  return { ok: true as const, wb, perm, canManage: canManageWorkbook(user, wb) };
}

const archivedRes = () => json({ error: "Lembar Kerja sedang diarsipkan — keluarkan dari Arsip untuk berdiskusi." }, 409);

/** Daftar komentar seluruh sel (siapa pun yang boleh melihat workbook). */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const r = await loadWb(g.user, (await params).id);
  if (!r.ok) return r.res;
  const rows = await prisma.sheetCellComment.findMany({ where: { workbookId: r.wb.id }, orderBy: { createdAt: "asc" }, take: 2000, select: COMMENT_SELECT });
  return json({ comments: rows.map(toCommentDto) });
}

/** Tambah komentar (izin minimal Lihat). @Nama mengirim email ringkas secara non-blocking. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const r = await loadWb(g.user, (await params).id);
  if (!r.ok) return r.res;
  if (r.wb.archivedAt) return archivedRes();
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, 400);
  const { tabId, cellKey, body } = parsed.data;
  const tab = await prisma.sheetTab.findFirst({ where: { id: tabId, workbookId: r.wb.id }, select: { name: true, rowCount: true, colCount: true } });
  if (!tab) return json({ error: "Tab tidak ditemukan." }, 404);
  const pos = parseCellKey(cellKey);
  if (!pos || pos.r >= tab.rowCount || pos.c >= tab.colCount) return json({ error: "Sel di luar area tab." }, 400);
  if (await commentLimitReached(r.wb.id)) return json({ error: "Batas komentar Lembar Kerja ini sudah tercapai." }, 409);
  const created = await prisma.sheetCellComment.create({ data: { workbookId: r.wb.id, tabId, cellKey, body, authorId: g.user.id }, select: COMMENT_SELECT });
  // Kegagalan email tidak memengaruhi komentar yang sudah tersimpan.
  after(async () => {
    await sendMentionEmails({ workbook: r.wb, tabName: tab.name, cellKey, body, author: { id: g.user.id, name: g.user.name } });
  });
  return json({ comment: toCommentDto(created) }, 201);
}

/** Tandai Selesai / buka lagi utas satu sel (penyunting, pengelola, atau pembuka utas). */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const r = await loadWb(g.user, (await params).id);
  if (!r.ok) return r.res;
  if (r.wb.archivedAt) return archivedRes();
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Data tidak valid." }, 400);
  const { tabId, cellKey, resolved } = parsed.data;
  const first = await prisma.sheetCellComment.findFirst({ where: { workbookId: r.wb.id, tabId, cellKey }, orderBy: { createdAt: "asc" }, select: { authorId: true } });
  if (!first) return json({ error: "Diskusi tidak ditemukan." }, 404);
  if (r.perm !== "EDIT" && !r.canManage && first.authorId !== g.user.id) return json({ error: "Hanya penyunting atau pembuka diskusi yang dapat menandai selesai." }, 403);
  const res = await prisma.sheetCellComment.updateMany({ where: { workbookId: r.wb.id, tabId, cellKey, resolved: !resolved }, data: { resolved } });
  return json({ ok: true, updated: res.count });
}

/** Hapus satu komentar (penulis atau pengelola workbook). */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const r = await loadWb(g.user, (await params).id);
  if (!r.ok) return r.res;
  if (r.wb.archivedAt) return archivedRes();
  const parsed = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Data tidak valid." }, 400);
  const c = await prisma.sheetCellComment.findFirst({ where: { id: parsed.data.commentId, workbookId: r.wb.id }, select: { id: true, authorId: true } });
  if (!c) return json({ error: "Komentar tidak ditemukan." }, 404);
  if (c.authorId !== g.user.id && !r.canManage) return json({ error: "Hanya penulis atau pengelola yang dapat menghapus komentar." }, 403);
  await prisma.sheetCellComment.delete({ where: { id: c.id } });
  return json({ ok: true });
}
