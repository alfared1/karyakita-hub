import { NextRequest, NextResponse } from "next/server";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createTaskSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { searchParams } = req.nextUrl;
  const sprintId = searchParams.get("sprintId") || undefined;
  const assigneeId = searchParams.get("assigneeId") || undefined;
  const statusParam = searchParams.get("status") as TaskStatus | null;

  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: null,
      ...(sprintId ? { sprintId } : {}),
      ...(assigneeId ? { assigneeId } : {}),
      ...(statusParam && Object.values(TaskStatus).includes(statusParam)
        ? { status: statusParam }
        : {}),
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    include: {
      assignee: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      reviewedBy: {
        select: { id: true, name: true, fullName: true },
      },
      sprint: {
        select: { id: true, title: true, isAcademicFreeze: true },
      },
    },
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

  const task = await prisma.task.create({
    data: {
      sprintId: parsed.data.sprintId,
      assigneeId: parsed.data.assigneeId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      driveLink: parsed.data.driveLink?.trim() || null,
      dueDate: new Date(parsed.data.dueDate),
    },
    include: {
      assignee: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      reviewedBy: {
        select: { id: true, name: true, fullName: true },
      },
      sprint: {
        select: { id: true, title: true, isAcademicFreeze: true },
      },
    },
  });

  return NextResponse.json({ task }, { status: 201 });
}
