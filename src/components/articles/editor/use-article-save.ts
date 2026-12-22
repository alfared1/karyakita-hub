"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ArticleStatus } from "@prisma/client";
import { articleRequest, type ArticleItem } from "@/components/articles/types";
import { isLiveStatus, type ArticleForm } from "@/components/articles/editor/form";

const AUTOSAVE_MS = 1500;

/**
 * - pending/saving : perubahan menunggu atau sedang dikirim.
 * - local          : artikel tayang/terjadwal; perubahan disimpan di perangkat sampai tombol utama ditekan,
 *                    supaya tulisan setengah jadi tidak langsung muncul di website publik.
 */
export type SaveState = "idle" | "pending" | "saving" | "saved" | "local" | "error" | "conflict";

interface LocalDraft {
  form: ArticleForm;
  base: string | null;
}

const localKey = (id: string) => `kk_article_draft:${id}`;

function readLocal(id: string): LocalDraft | null {
  try {
    const raw = window.localStorage.getItem(localKey(id));
    return raw ? (JSON.parse(raw) as LocalDraft) : null;
  } catch {
    return null;
  }
}

export function useArticleSave(article: ArticleItem | null, initial: ArticleForm) {
  const [form, setForm] = useState(initial);
  const [id, setId] = useState(article?.id ?? null);
  const [serverStatus, setServerStatus] = useState<ArticleStatus>(article?.status ?? "DRAFT");
  const [liveSlug, setLiveSlug] = useState(article?.slug ?? "");
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);

  // Salinan ref: antrean simpan berjalan di luar siklus render dan harus membaca nilai terbaru.
  const ref = useRef({ form: initial, id: article?.id ?? null, status: article?.status ?? ("DRAFT" as ArticleStatus), base: article?.updatedAt ?? null });
  const edits = useRef(0);
  const savedEdits = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const storeLocal = useCallback(() => {
    const { id: articleId, form: f, base } = ref.current;
    try {
      if (articleId) window.localStorage.setItem(localKey(articleId), JSON.stringify({ form: f, base } satisfies LocalDraft));
    } catch {
      // Penyimpanan perangkat penuh atau diblokir; status simpan tetap terlihat di top bar.
    }
  }, []);

  const send = useCallback(
    async (commit?: ArticleStatus): Promise<boolean> => {
      const r = ref.current;
      const version = edits.current;
      setState("saving");
      setError(null);
      // Simpan otomatis tidak pernah menjadwalkan atau menayangkan; itu hanya lewat tombol utama.
      const status = commit ?? (isLiveStatus(r.form.status) ? undefined : r.form.status);
      const body = { ...r.form, status, autosave: commit ? undefined : true, expectedUpdatedAt: r.base ?? undefined };
      const res = r.id
        ? await articleRequest<{ item: ArticleItem }>(`/api/articles/${r.id}`, "PATCH", body)
        : await articleRequest<{ item: ArticleItem }>("/api/articles", "POST", body);

      if (!res.ok) {
        storeLocal();
        setError(res.error);
        setState(res.status === 409 ? "conflict" : "error");
        return false;
      }
      const { item } = res.data;
      if (!r.id) {
        // Ganti alamat tanpa navigasi agar kursor & riwayat undo tidak hilang.
        window.history.replaceState(null, "", `/articles/${item.id}`);
        setId(item.id);
      }
      ref.current = { ...ref.current, id: item.id, status: item.status, base: item.updatedAt };
      setServerStatus(item.status);
      setLiveSlug(item.slug);
      if (commit) {
        ref.current.form = { ...ref.current.form, status: item.status };
        setForm(ref.current.form);
      }
      savedEdits.current = version;
      if (edits.current === version) {
        window.localStorage.removeItem(localKey(item.id));
        setState("saved");
      } else setState("pending");
      return true;
    },
    [storeLocal]
  );

  const enqueue = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(job, job);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  /** Kirim perubahan yang tertunda sekarang juga (draf → server, artikel tayang → perangkat). */
  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    return enqueue(async () => {
      if (edits.current === savedEdits.current) return true;
      if (isLiveStatus(ref.current.status)) {
        storeLocal();
        setState("local");
        return true;
      }
      return send();
    });
  }, [enqueue, send, storeLocal]);

  const update = useCallback(
    (patch: Partial<ArticleForm>) => {
      const next = { ...ref.current.form, ...patch };
      ref.current.form = next;
      setForm(next);
      edits.current += 1;
      setState((s) => (s === "conflict" ? s : "pending"));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS);
    },
    [flush]
  );

  /** Tombol utama: tayangkan, jadwalkan, perbarui, atau tarik. */
  const commit = useCallback(
    (status: ArticleStatus): Promise<boolean> => {
      window.clearTimeout(timer.current);
      return enqueue(async () => {
        if (!ref.current.id && !(await send())) return false;
        return send(status);
      });
    },
    [enqueue, send]
  );

  /** Pilihan "Timpa" saat bentrok: lepas pemeriksaan versi untuk satu kali kirim. */
  const overwrite = useCallback(() => {
    ref.current.base = null;
    edits.current += 1;
    if (isLiveStatus(ref.current.status)) return commit(ref.current.status);
    return flush();
  }, [commit, flush]);

  const discardLocal = useCallback(() => {
    if (ref.current.id) window.localStorage.removeItem(localKey(ref.current.id));
    savedEdits.current = edits.current;
    window.location.reload();
  }, []);

  /** Pulihkan salinan perangkat setelah halaman dimuat ulang. */
  const restore = useCallback((): ArticleForm | null => {
    const articleId = ref.current.id;
    const draft = articleId ? readLocal(articleId) : null;
    if (!draft?.form) return null;
    const next = { ...ref.current.form, ...draft.form };
    ref.current = { ...ref.current, form: next, base: draft.base };
    setForm(next);
    edits.current += 1;
    if (isLiveStatus(ref.current.status)) setState("local");
    else void flush();
    return next;
  }, [flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (edits.current === savedEdits.current) return;
      if (isLiveStatus(ref.current.status)) storeLocal();
      else e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.clearTimeout(timer.current);
    };
  }, [storeLocal]);

  return { form, id, serverStatus, liveSlug, state, error, setError, update, flush, commit, overwrite, discardLocal, restore };
}
