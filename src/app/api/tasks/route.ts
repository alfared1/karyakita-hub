import { NextRequest, NextResponse, after } from "next/server";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createTaskSchema } from "@/lib/validators";
import { getSprintWeekFromDate } from "@/lib/sprint-week";
import {
  ALL_TEAM,
  ALL_TEAM_FORBIDDEN,
  TASK_INCLUDE,
  canAssignAllTeam,
  isActiveMember,
  resolveWeeklySprint,
  visibleToMember,
} from "@/lib/task-server";
import { sendTaskCreatedNotification } from "@/lib/mail";

// nodemailer butuh Node.js runtime (bukan Edge).
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { searchParams } = req.nextUrl;
  const sprintId = searchParams.get("sprintId") || undefined;
  const assigneeId = searchParams.get("assigneeId") || undefined;
  const statusParam = searchParams.get("status") as TaskStatus | null;
  const scope = searchParams.get("assignScope");

  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: null,
      ...(sprintId ? { sprintId } : {}),
      // Tugas Seluruh Tim ikut tampil untuk setiap anggota (termasuk filter "Tugas Saya").
      ...(assigneeId ? visibleToMember(assigneeId) : {}),
      ...(scope === ALL_TEAM ? { assignScope: ALL_TEAM } : {}),
      ...(statusParam && Object.values(TaskStatus).includes(statusParam)
        ? { status: statusParam }
        : {}),
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    include: TASK_INCLUDE,
  });

  return NextResponse.json({ tasks });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data tugas tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }
  const data = parsed.data;
  const allTeam = data.assignScope === ALL_TEAM;

  if (allTeam && !canAssignAllTeam(session.user.role)) {
    return forbiddenResponse(ALL_TEAM_FORBIDDEN);
  }
  if (!allTeam && !(await isActiveMember(data.assigneeId!))) {
    return NextResponse.json(
      { error: "Penanggung jawab tidak ditemukan atau sudah nonaktif.", fieldErrors: { assigneeId: ["Pilih anggota tim yang aktif."] } },
      { status: 400 }
    );
  }

  const dueYmd = data.dueDate.slice(0, 10);
  let sprintId = data.sprintId;
  if (data.sprintWeek) {
    // Pekan pilihan pengguna disimpan apa adanya; bulannya mengikuti tanggal tenggat.
    sprintId = await resolveWeeklySprint(dueYmd, data.sprintWeek);
  } else if (!(await prisma.weeklySprint.findUnique({ where: { id: sprintId! }, select: { id: true } }))) {
    sprintId = await resolveWeeklySprint(dueYmd, getSprintWeekFromDate(dueYmd));
  }

  const task = await prisma.task.create({
    data: {
      createdById: session.user.id,
      createdByName: session.user.name ?? null,
      sprintId: sprintId!,
      assignScope: allTeam ? ALL_TEAM : "INDIVIDUAL",
      assigneeId: allTeam ? null : data.assigneeId!,
      title: data.title,
      description: data.description,
      status: data.status,
      driveLink: data.driveLink?.trim() || null,
      dueDate: new Date(dueYmd),
    },
    include: TASK_INCLUDE,
  });

  // Satu titik pusat untuk Papan Tugas, Kalender Beranda, dan draf AI. Email dikirim setelah respons
  // terkirim (after) dan tidak pernah membuat penyimpanan tugas gagal.
  after(async () => {
    try {
      await sendTaskCreatedNotification({ task, creatorName: session.user.name });
    } catch (err) {
      console.error("[Mail] Notifikasi tugas baru gagal:", err instanceof Error ? err.message : err);
    }
  });

  return NextResponse.json({ task }, { status: 201 });
}
