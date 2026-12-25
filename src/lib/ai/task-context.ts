import "server-only";
import { prisma } from "@/lib/prisma";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "CEO & CTO (SUPER_ADMIN)",
  FINANCE_ADMIN: "CFO (FINANCE_ADMIN)",
  OPS_ADMIN: "COO (OPS_ADMIN)",
  TECH_CRM: "Tech & CRM (TECH_CRM)",
  MEMBER: "Anggota (MEMBER)",
};

const clean = (s: string | null | undefined) => (s ?? "").replace(/[<>|\n\r]/g, " ").trim();

/** Tanggal hari ini menurut WIB, mis. "2026-12-25 (Jumat)". */
export function todayWibLabel(now = new Date()) {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const day = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long" }).format(now);
  return `${ymd} (${day})`;
}

/** Konteks ringan untuk menyusun Draf Tugas: tanggal WIB, pengguna login, dan anggota tim aktif beserta id-nya. */
export async function buildTaskContext(user: { id: string; name: string | null; role: string }) {
  const members = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, fullName: true, role: true, division: true },
  });
  return [
    "<konteks_tugas>",
    `Hari ini (WIB): ${todayWibLabel()}`,
    `Pengguna login: ${clean(user.name) || "Anggota"} | id ${user.id} | ${ROLE_LABEL[user.role] ?? user.role}`,
    "Anggota tim aktif (id | nama | nama lengkap | jabatan | divisi):",
    ...members.map((m) => `- ${m.id} | ${clean(m.name)} | ${clean(m.fullName)} | ${ROLE_LABEL[m.role] ?? m.role} | ${clean(m.division)}`),
    "</konteks_tugas>",
  ].join("\n");
}
