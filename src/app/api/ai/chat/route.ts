import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGeminiKey, getModeConfig } from "@/lib/ai/config";
import { streamGemini, trimHistory } from "@/lib/ai/gemini";
import { buildDataHub, resolveScopes } from "@/lib/ai/grounding";
import { AI_INLINE_MIME, AI_LIMITS, type AiErrorCode, type AiStreamEvent } from "@/lib/ai/protocol";
import { takeAiSlot } from "@/lib/ai/rate-limit";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { getActiveSession } from "@/lib/rbac";
import { buildTaskContext } from "@/lib/ai/task-context";
import { navPromptFor } from "@/lib/ai/nav-action";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const requestSchema = z.object({
  mode: z.enum(["cepat", "mendalam"]),
  presetId: z.enum(["proposal", "kontrak", "copywriting", "syura"]).nullable(),
  scopes: z.array(z.enum(["tugas", "klien", "keuangan", "monev", "academy"])).max(5),
  /** Nama halaman Hub yang sedang dibuka (tombol AI melayang); hanya huruf, angka, dan tanda baca ringan. */
  page: z
    .string()
    .trim()
    .max(60)
    .regex(/^[\p{L}\p{N} &·,()\-]*$/u)
    .optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(AI_LIMITS.messageChars),
        files: z
          .array(
            z.object({
              name: z.string().max(200),
              mimeType: z.enum(AI_INLINE_MIME),
              data: z.string().min(1).regex(/^[A-Za-z0-9+/]+=*$/),
            })
          )
          .max(AI_LIMITS.attachmentsPerMessage)
          .optional(),
      })
    )
    .min(1)
    .max(AI_LIMITS.messagesPerRequest)
    .refine((m) => m[m.length - 1].role === "user"),
});

function fail(status: number, code: AiErrorCode, error: string, retryable = false, headers?: HeadersInit) {
  return NextResponse.json({ error, code, retryable }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await getActiveSession();
  } catch (err) {
    console.error("[Asisten AI] Gagal memeriksa sesi:", err);
    return fail(503, "unavailable", "Database Hub sedang tidak bisa dihubungi. Coba lagi sebentar lagi.", true);
  }
  if (!session) return fail(401, "auth", "Sesi Anda berakhir. Silakan masuk kembali dengan akun Google Co-Founder.");
  const { user } = session;

  const tooLarge = () => fail(413, "too_large", "Ukuran pesan dan lampiran terlalu besar. Maksimal sekitar 2,5 MB sekali kirim.");
  if (Number(req.headers.get("content-length") ?? 0) > AI_LIMITS.bodyBytes) return tooLarge();

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "invalid", "Pesan tidak bisa diproses. Periksa isi dan lampirannya.");
  const { mode, presetId, scopes, messages, page } = parsed.data;
  const inline = messages.flatMap((m) => m.files ?? []).reduce((sum, f) => sum + f.data.length, 0);
  if (inline > AI_LIMITS.inlineBase64Chars) return tooLarge();

  const apiKey = getGeminiKey();
  if (!apiKey) {
    return fail(503, "config", "Asisten AI belum aktif: GEMINI_API_KEY belum diatur di server Hub. Hubungi Alfatih.");
  }

  const waitSeconds = takeAiSlot(user.id, mode);
  if (waitSeconds > 0) {
    return fail(
      429,
      "rate_limit",
      `Terlalu banyak pesan dalam 10 menit terakhir. Coba lagi dalam ${Math.ceil(waitSeconds / 60)} menit.`,
      true,
      { "Retry-After": String(waitSeconds) }
    );
  }

  const config = getModeConfig(mode);
  const recentUserText = messages
    .filter((m) => m.role === "user")
    .slice(-3)
    .map((m) => m.content.slice(0, 2_000))
    .join("\n");

  let hub;
  let taskContext = "";
  let navPrompt = "";
  try {
    let coFounder: { isCoFounder: boolean } | null;
    [hub, taskContext, coFounder] = await Promise.all([
      buildDataHub(user, resolveScopes(scopes, presetId, recentUserText)),
      buildTaskContext({ id: user.id, name: user.name ?? null, role: String(user.role) }),
      prisma.user.findUnique({ where: { id: user.id }, select: { isCoFounder: true } }),
    ]);
    // Katalog rute resmi sesuai peran: AI hanya boleh mengarahkan ke halaman yang diizinkan.
    navPrompt = navPromptFor({ role: String(user.role), isCoFounder: !!coFounder?.isCoFounder });
  } catch (err) {
    console.error("[Asisten AI] Gagal memuat data Hub:", err);
    return fail(503, "unavailable", "Data Hub sedang tidak bisa dimuat. Coba lagi sebentar lagi.", true);
  }

  const upstream = new AbortController();
  req.signal.addEventListener("abort", () => upstream.abort());

  const encoder = new TextEncoder();
  const encode = (event: AiStreamEvent) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Komentar SSE menjaga koneksi tetap hidup selama model berpikir.
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          clearInterval(ping);
        }
      }, 10_000);
      try {
        controller.enqueue(encode({ type: "meta", sources: hub.loaded }));
        for await (const event of streamGemini({
          apiKey,
          config,
          system: buildSystemPrompt({
            mode,
            presetId,
            taskContext,
            navPrompt,
            dataHub: page
              ? `${hub.text}\n\n# Konteks Halaman\nPengguna (${user.role}) sedang membuka halaman "${page}" di KaryaKita Hub. Jawab ringkas; panel obrolan ini sempit.`
              : hub.text,
          }),
          messages: trimHistory(messages, config.historyChars),
          signal: upstream.signal,
        })) {
          controller.enqueue(encode(event));
        }
        controller.close();
      } catch (err) {
        // Klien menutup koneksi (tombol Stop) membuat enqueue gagal; itu bukan kesalahan.
        if (!upstream.signal.aborted) console.error("[Asisten AI] Stream gagal:", err);
        upstream.abort();
        try {
          controller.close();
        } catch {}
      } finally {
        clearInterval(ping);
      }
    },
    cancel() {
      upstream.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
