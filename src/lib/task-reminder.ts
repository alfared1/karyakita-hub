/**
 * Pengiriman pengingat tenggat tugas (H-1 & -5 jam) lewat Gmail SMTP. Dipanggil oleh
 * /api/cron/task-reminders (GitHub Actions tiap 15 menit). Hanya untuk server.
 *
 * Anti-duplikat: penanda reminder24hSentAt / reminder5hSentAt "diklaim" secara atomik sebelum
 * mengirim (updateMany … WHERE penanda IS NULL), lalu dikembalikan ke null bila pengiriman gagal.
 * Hasil akhirnya sama dengan "tandai setelah berhasil", tetapi dua pemanggilan yang tumpang-tindih
 * tidak akan mengirim email ganda.
 */
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TASK_STATUS_META } from "@/lib/constants";
import { appBaseUrl, createMailTransport, isValidClaimedEmail, readSmtpConfig } from "@/lib/mail";
import {
  buildReminderEmail,
  dueReminderStage,
  effectiveDeadline,
  formatTimestampWib,
  type ReminderStage,
} from "@/lib/task-reminder-core";

const ALL_TEAM = "ALL_TEAM";
/** Status yang tidak perlu diingatkan: hasil sudah dikumpulkan (menunggu review) atau selesai. */
const FINISHED: TaskStatus[] = [TaskStatus.DONE, TaskStatus.IN_REVIEW];

export interface TaskReminderSummary {
  ok: boolean;
  reason?: string;
  checkedCount: number;
  sent24hCount: number;
  sent5hCount: number;
  skippedCount: number;
  errorCount: number;
  timestampWib: string;
}

type Candidate = Awaited<ReturnType<typeof loadCandidates>>[number];

async function loadCandidates(now: Date) {
  // Tenggat tanggal-saja (00.00 UTC) baru berakhir 23.59 WIB = 16.59 UTC hari itu, jadi rentang
  // kueri dibuat longgar; jendela pastinya dihitung ulang per tugas dengan effectiveDeadline().
  return prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: FINISHED },
      dueDate: { gt: new Date(now.getTime() - 24 * 3_600_000), lte: new Date(now.getTime() + 48 * 3_600_000) },
      OR: [{ reminder24hSentAt: null }, { reminder5hSentAt: null }],
    },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      isBlocked: true,
      assignScope: true,
      assigneeId: true,
      dueDate: true,
      reminder24hSentAt: true,
      reminder5hSentAt: true,
      assignee: { select: { email: true, isActive: true, division: true } },
    },
    orderBy: { dueDate: "asc" },
    take: 200,
  });
}

/** Penerima: PIC (tugas perorangan) atau anggota aktif terklaim yang belum mengumpulkan (tugas Seluruh Tim). */
async function resolveRecipients(task: Candidate): Promise<string[]> {
  const unique = new Set<string>();
  if (task.assignScope === ALL_TEAM || !task.assigneeId) {
    const [members, subs] = await Promise.all([
      prisma.user.findMany({ where: { isActive: true, email: { not: null } }, select: { id: true, email: true, isActive: true } }),
      prisma.taskMemberSubmission.findMany({ where: { taskId: task.id }, select: { userId: true, status: true } }),
    ]);
    const finished = new Set(subs.filter((s) => FINISHED.includes(s.status)).map((s) => s.userId));
    for (const m of members) {
      if (finished.has(m.id) || !isValidClaimedEmail(m)) continue;
      unique.add(m.email!.trim().toLowerCase());
    }
  } else if (isValidClaimedEmail(task.assignee)) {
    unique.add(task.assignee!.email!.trim().toLowerCase());
  }
  return [...unique];
}

const flagField = (stage: ReminderStage) => (stage === "24H" ? "reminder24hSentAt" : "reminder5hSentAt");

export async function runTaskReminders(now: Date = new Date()): Promise<TaskReminderSummary> {
  const summary: TaskReminderSummary = {
    ok: true,
    checkedCount: 0,
    sent24hCount: 0,
    sent5hCount: 0,
    skippedCount: 0,
    errorCount: 0,
    timestampWib: formatTimestampWib(now),
  };

  const config = readSmtpConfig();
  if (!config) {
    console.warn("[Reminder] SMTP_USER atau SMTP_PASS belum dikonfigurasi. Pengingat dilewati.");
    return { ...summary, ok: false, reason: "smtp_not_configured" };
  }

  const candidates = await loadCandidates(now);
  summary.checkedCount = candidates.length;
  if (candidates.length === 0) return summary;

  const transporter = createMailTransport(config);
  const appUrl = appBaseUrl();

  for (const task of candidates) {
    const deadline = effectiveDeadline(task.dueDate);
    const stage = dueReminderStage(deadline, now, task);
    if (!stage) {
      summary.skippedCount += 1;
      continue;
    }
    const field = flagField(stage);
    let claimed = false;
    try {
      const recipients = await resolveRecipients(task);
      if (recipients.length === 0) {
        summary.skippedCount += 1;
        continue;
      }

      // Klaim atomik: hanya satu pemanggilan yang berhasil mengisi penanda ini.
      const claim = await prisma.task.updateMany({ where: { id: task.id, [field]: null }, data: { [field]: now } });
      if (claim.count === 0) {
        summary.skippedCount += 1;
        continue;
      }
      claimed = true;

      const division =
        task.assignScope === ALL_TEAM || !task.assigneeId ? "Seluruh Tim" : task.assignee?.division?.trim() || "Tim KaryaKita";
      const statusLabel = TASK_STATUS_META[task.status].label + (task.isBlocked ? " · Terkendala" : "");
      const content = buildReminderEmail(
        stage,
        { id: task.id, title: task.title, description: task.description, division, statusLabel, deadline },
        appUrl,
        now
      );

      const single = recipients.length === 1;
      await transporter.sendMail({
        from: { name: config.fromName, address: config.user },
        to: single ? recipients[0] : config.user,
        ...(single ? {} : { bcc: recipients }),
        subject: content.subject,
        text: content.text,
        html: content.html,
      });

      // -5 jam menggantikan H-1 yang terlewat: tandai H-1 juga agar tugas tidak diperiksa ulang.
      if (stage === "5H" && !task.reminder24hSentAt) {
        await prisma.task.updateMany({ where: { id: task.id, reminder24hSentAt: null }, data: { reminder24hSentAt: now } });
      }
      if (stage === "24H") summary.sent24hCount += 1;
      else summary.sent5hCount += 1;
      console.info(`[Reminder] ${stage} tugas ${task.id} terkirim ke ${recipients.length} penerima.`);
    } catch (err) {
      summary.errorCount += 1;
      // Jangan mencetak objek error utuh: bisa memuat konfigurasi transport.
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[Reminder] Gagal ${stage} tugas ${task.id}: ${message}`);
      if (claimed) {
        await prisma.task
          .updateMany({ where: { id: task.id, [field]: now }, data: { [field]: null } })
          .catch(() => console.error(`[Reminder] Gagal mengembalikan penanda ${field} tugas ${task.id}.`));
      }
    }
  }

  return summary;
}
