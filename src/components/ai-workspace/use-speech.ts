"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Web Speech API belum ada di lib.dom TypeScript.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function getRecognition(): (new () => Recognition) | null {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const MESSAGE: Record<string, string> = {
  "not-allowed": "Izin mikrofon ditolak. Aktifkan mikrofon untuk situs ini di pengaturan browser.",
  "service-not-allowed": "Izin mikrofon ditolak. Aktifkan mikrofon untuk situs ini di pengaturan browser.",
  "audio-capture": "Mikrofon tidak ditemukan. Periksa perangkat Anda.",
  network: "Layanan pengenal suara tidak bisa dihubungi. Periksa koneksi internet.",
  "no-speech": "Suara belum terdengar. Coba bicara lagi.",
};

/** Satu sesi dikte bahasa Indonesia. `onEnd` menerima transkrip akhir (bisa kosong). */
export function useSpeech(opts: { continuous: boolean; onText?: (text: string) => void; onEnd?: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<Recognition | null>(null);
  const handlers = useRef(opts);
  handlers.current = opts;

  const start = useCallback(() => {
    const Ctor = getRecognition();
    if (!Ctor) {
      setError("Browser ini belum mendukung dikte suara. Gunakan Chrome, Edge, atau Safari.");
      return;
    }
    ref.current?.abort();
    const rec = new Ctor();
    let text = "";
    let failed = false;
    rec.lang = "id-ID";
    rec.continuous = handlers.current.continuous;
    rec.interimResults = true;
    rec.onresult = (e) => {
      text = Array.from(e.results, (r) => r[0].transcript).join(" ").replace(/\s+/g, " ").trim();
      handlers.current.onText?.(text);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      failed = true;
      setError(MESSAGE[e.error] ?? "Dikte suara terhenti. Coba lagi.");
    };
    rec.onend = () => {
      if (ref.current !== rec) return;
      ref.current = null;
      setListening(false);
      if (!failed) handlers.current.onEnd?.(text);
    };
    ref.current = rec;
    setError(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      ref.current = null;
      setError("Mikrofon sedang dipakai. Coba lagi.");
    }
  }, []);

  const stop = useCallback(() => ref.current?.stop(), []);
  const cancel = useCallback(() => {
    const rec = ref.current;
    ref.current = null;
    rec?.abort();
    setListening(false);
  }, []);

  useEffect(() => cancel, [cancel]);

  return { listening, error, start, stop, cancel, clearError: () => setError(null) };
}
