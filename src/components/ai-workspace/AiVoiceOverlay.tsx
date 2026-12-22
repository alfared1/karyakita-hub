"use client";

import { useContext, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Mic, X } from "lucide-react";
import { IconButton, PortalContext } from "./ui";
import { useSpeech } from "./use-speech";

const BARS = 28;

/**
 * Menggerakkan batang gelombang dari volume mikrofon (Web Audio API). Di ponsel, membuka mikrofon
 * dua kali membuat pengenal suara gagal, jadi di sana gelombang bergerak lembut tanpa membaca volume.
 */
function useWave(active: boolean, bars: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let closed = false;
    let stream: MediaStream | null = null;
    let audio: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let data = new Uint8Array(0);

    if (!window.matchMedia("(pointer: coarse)").matches && navigator.mediaDevices) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((s) => {
          if (closed) return s.getTracks().forEach((t) => t.stop());
          stream = s;
          audio = new AudioContext();
          analyser = audio.createAnalyser();
          analyser.fftSize = 128;
          data = new Uint8Array(analyser.frequencyBinCount);
          audio.createMediaStreamSource(s).connect(analyser);
        })
        .catch(() => undefined); // Pengenal suara melaporkan sendiri masalah izin mikrofon.
    }

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (time: number) => {
      analyser?.getByteFrequencyData(data);
      const nodes = bars.current?.children ?? [];
      for (let i = 0; i < nodes.length; i++) {
        const fromCenter = Math.abs(i - (BARS - 1) / 2) / (BARS / 2);
        const level = analyser ? data[Math.floor(fromCenter * 40)] / 255 : calm ? 0.2 : 0.22 + 0.16 * Math.sin(time / 320 + i * 0.55);
        (nodes[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.08, level * (1 - fromCenter * 0.35))})`;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      void audio?.close();
    };
  }, [active, bars]);
}

export function AiVoiceOverlay({ onClose, onSubmit }: { onClose: () => void; onSubmit: (text: string) => void }) {
  const container = useContext(PortalContext);
  const bars = useRef<HTMLDivElement>(null);
  const [transcript, setTranscript] = useState("");
  const [empty, setEmpty] = useState(false);
  const speech = useSpeech({
    continuous: false,
    onText: setTranscript,
    onEnd: (text) => (text ? onSubmit(text) : setEmpty(true)),
  });
  const { start, listening, error } = speech;
  useWave(listening, bars);

  useEffect(() => {
    start();
  }, [start]);

  const retry = () => {
    setTranscript("");
    setEmpty(false);
    start();
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal container={container}>
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-10 bg-[var(--ai-bg)] px-6 text-center animate-in fade-in-0"
        >
          <IconButton label="Tutup mode suara" onClick={onClose} className="absolute right-4 top-4">
            <X strokeWidth={1.75} />
          </IconButton>
          <Dialog.Title className="font-heading text-[22px] font-bold tracking-[-0.02em]">
            {listening ? "Silakan bicara" : error || empty ? "Belum ada yang tertangkap" : "Mengirim…"}
          </Dialog.Title>
          <div ref={bars} aria-hidden className="flex h-32 items-center gap-1.5">
            {Array.from({ length: BARS }, (_, i) => (
              <span key={i} className="ai-bar h-full w-1.5 rounded-full" style={{ transform: "scaleY(0.08)" }} />
            ))}
          </div>
          <p aria-live="polite" className="min-h-[3.5rem] max-w-[560px] text-[17px] leading-relaxed">
            {transcript || (
              <span className="text-[var(--ai-muted)]">
                {error ?? (empty ? "Suara belum terdengar. Coba bicara lagi." : "Pesan terkirim otomatis saat Anda selesai bicara.")}
              </span>
            )}
          </p>
          {listening ? (
            <button type="button" onClick={speech.stop} className="min-h-[44px] rounded-full bg-[#0F4C3A] px-6 text-[14px] font-semibold text-white hover:bg-[#0B3B2D]">
              Selesai & Kirim
            </button>
          ) : (
            <button type="button" onClick={retry} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0F4C3A] px-6 text-[14px] font-semibold text-white hover:bg-[#0B3B2D]">
              <Mic className="h-4 w-4" strokeWidth={1.75} />
              Bicara Lagi
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
