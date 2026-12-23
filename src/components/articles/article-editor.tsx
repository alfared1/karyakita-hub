"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleHelp,
  ExternalLink,
  Eye,
  ImagePlus,
  Loader2,
  Monitor,
  PanelLeft,
  Redo2,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Undo2,
} from "lucide-react";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { docToMarkdown, markdownToDoc, type CalloutTone, type DocNode } from "@/lib/article-markdown";
import { COVER_POSITIONS, checkBrandCopy, countWords, estimateReadTime, publicArticleUrl, slugifyTitle } from "@/lib/articles";
import { articleSchema } from "@/lib/article-validators";
import { cn } from "@/lib/utils";
import { ArticlePreview } from "@/components/articles/article-preview";
import { calloutNode, type EditorDialogs } from "@/components/articles/editor/blocks";
import { BlockControls, FloatingToolbar, SlashMenu, TableToolbar } from "@/components/articles/editor/canvas-controls";
import { SlashStore, createExtensions } from "@/components/articles/editor/extensions";
import { isLiveStatus, slugFollowsTitle, toForm } from "@/components/articles/editor/form";
import { LeftPanel, type PanelTab } from "@/components/articles/editor/left-panel";
import { MediaDialog, type MediaRequest, type PickedImage } from "@/components/articles/editor/media-dialog";
import { SettingsDrawer, type AuthorOption, type DrawerTab } from "@/components/articles/editor/settings-drawer";
import type { ArticleTemplate } from "@/components/articles/editor/templates";
import { altFromFileName, uploadArticleImage } from "@/components/articles/editor/upload";
import { useArticleSave, type SaveState } from "@/components/articles/editor/use-article-save";
import type { ArticleItem, ArticlePermissions } from "@/components/articles/types";
import { OnboardingTour, type TourMode, type TourTarget } from "@/components/articles/editor/onboarding-tour";
import type { ArticleOnboardingStatus } from "@/lib/onboarding";
import { useConfirm } from "@/components/shared/confirm-dialog";

const SAVE_LABEL: Record<SaveState, string> = {
  idle: "",
  pending: "Menyimpan...",
  saving: "Menyimpan...",
  saved: "Tersimpan otomatis",
  local: "Perubahan belum tayang",
  error: "Belum tersimpan",
  conflict: "Belum tersimpan",
};

const barButton =
  "inline-flex h-9 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-2 text-[13px] sm:min-w-9 font-semibold text-[var(--ke-ink)] transition-colors hover:bg-[var(--ke-tint)] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--ke-accent)_40%,transparent)]";

export function ArticleEditor({
  article,
  defaults,
  authors,
  permissions,
  onboarding,
}: {
  article: ArticleItem | null;
  defaults: { authorName: string; authorRole: string };
  authors: AuthorOption[];
  permissions: ArticlePermissions;
  onboarding: ArticleOnboardingStatus;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [initial] = useState(() => toForm(article, defaults));
  const save = useArticleSave(article, initial);
  const { form, update, restore } = save;
  const autoSlug = useRef(slugFollowsTitle(article));

  const [panel, setPanel] = useState<PanelTab | null>(null);
  const [drawer, setDrawer] = useState<DrawerTab | null>(null);
  const [media, setMedia] = useState<MediaRequest>(null);
  const [template, setTemplate] = useState<ArticleTemplate | null>(null);
  const [preview, setPreview] = useState<"desktop" | "mobile" | null>(null);
  const [assetVersion, setAssetVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);

  /* ── Panduan wajib (Gated Onboarding) ── */

  const [onboardingStatus, setOnboardingStatus] = useState(onboarding);
  const [tour, setTour] = useState<{ mode: TourMode; key: number } | null>(() => (onboarding.completed ? null : { mode: "gate", key: 0 }));
  const [toast, setToast] = useState<string | null>(null);
  // Editor terkunci selama panduan wajib belum selesai: kanvas, judul, dan tombol tayang nonaktif.
  const locked = tour?.mode === "gate";

  /* ── Editor Tiptap ── */

  const [slash] = useState(() => new SlashStore());
  const [extensions] = useState(() => {
    const dialogs: EditorDialogs = {
      image: () => setMedia({ kind: "image" }),
      gallery: () => setMedia({ kind: "gallery" }),
      video: () => setMedia({ kind: "video" }),
    };
    return createExtensions(slash, dialogs);
  });
  // Markdown terakhir dari kanvas. Membuka artikel lama tidak boleh dianggap sebagai perubahan,
  // walau penulisannya dirapikan oleh konversi.
  const canvasMarkdown = useRef<string | null>(null);

  async function insertFiles(editor: Editor, files: File[], pos: number) {
    for (const file of files) {
      setNotice("Mengunggah gambar…");
      const res = await uploadArticleImage(file);
      setNotice(res.ok ? null : res.error);
      if (!res.ok) return;
      setAssetVersion((v) => v + 1);
      const at = Math.min(pos, editor.state.doc.content.size);
      editor.chain().focus().insertContentAt(at, figure({ src: res.asset.url, alt: altFromFileName(file.name), caption: "" })).run();
    }
  }
  const insertFilesRef = useRef(insertFiles);
  insertFilesRef.current = insertFiles;
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editable: onboarding.completed,
    extensions,
    content: markdownToDoc(initial.contentMarkdown),
    editorProps: {
      attributes: { class: "kk-article-prose", "aria-label": "Isi artikel", role: "textbox", "aria-multiline": "true" },
      handlePaste: (view, event) => {
        const files = imageFiles(event.clipboardData);
        // Word & Google Docs ikut menyalin gambar pratinjau; utamakan teksnya.
        if (files.length === 0 || event.clipboardData?.getData("text/plain")) return false;
        if (editorRef.current) void insertFilesRef.current(editorRef.current, files, view.state.selection.to);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = moved ? [] : imageFiles(event.dataTransfer);
        if (files.length === 0) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.to;
        if (editorRef.current) void insertFilesRef.current(editorRef.current, files, pos);
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      editorRef.current = e;
      canvasMarkdown.current = docToMarkdown(e.getJSON() as DocNode);
    },
    onUpdate: ({ editor: e }) => {
      const md = docToMarkdown(e.getJSON() as DocNode);
      if (canvasMarkdown.current === null || md === canvasMarkdown.current) return;
      canvasMarkdown.current = md;
      update({ contentMarkdown: md });
    },
  });

  const history = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ undo: e?.can().undo() ?? false, redo: e?.can().redo() ?? false }),
  });

  useEffect(() => {
    if (editor && editor.isEditable === locked) editor.setEditable(!locked, false);
  }, [editor, locked]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  function tourStep(target: TourTarget | null) {
    setDrawer(null);
    setPanel(target === "templates-sidebar" ? "template" : target === "brand-guard" ? "brand" : null);
  }

  function endTour() {
    setTour(null);
    setPanel(null);
  }

  function onboardingDone(status: ArticleOnboardingStatus) {
    setOnboardingStatus(status);
    endTour();
    setToast("Siap menulis! Panduan Editor telah diselesaikan.");
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>("[data-title-field]")?.focus());
    router.refresh();
  }

  async function resetOnboarding() {
    const res = await fetch("/api/user/onboarding/article-editor", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return false;
    setOnboardingStatus((await res.json()) as ArticleOnboardingStatus);
    setTour((t) => ({ mode: "gate", key: (t?.key ?? 0) + 1 }));
    return true;
  }

  /* ── Pulihkan perubahan yang belum terkirim dari perangkat ini ── */

  const restored = useRef(false);
  useEffect(() => {
    if (!editor || restored.current) return;
    restored.current = true;
    const draft = restore();
    if (!draft) return;
    const doc = markdownToDoc(draft.contentMarkdown);
    canvasMarkdown.current = null;
    editor.commands.setContent(doc, { emitUpdate: false });
    canvasMarkdown.current = docToMarkdown(editor.getJSON() as DocNode);
    setNotice("Perubahan yang belum tayang dipulihkan dari perangkat ini.");
  }, [editor, restore]);

  /* ── Data turunan ── */

  const warnings = useMemo(
    () =>
      checkBrandCopy(form.title, form.excerpt, form.contentMarkdown, form.coverAlt, form.tags.join("\n"), form.authorName, form.authorRole, form.externalMediaName),
    [form]
  );
  const words = useMemo(() => countWords(form.contentMarkdown), [form.contentMarkdown]);
  const live = isLiveStatus(save.serverStatus);

  const primary = (() => {
    if (form.status === "SCHEDULED") return { label: save.serverStatus === "SCHEDULED" ? "Perbarui" : "Jadwalkan", status: "SCHEDULED" as const };
    if (live && form.status !== "PUBLISHED") {
      return { label: save.serverStatus === "PUBLISHED" ? "Tarik dari Web" : "Batalkan Jadwal", status: form.status };
    }
    return { label: save.serverStatus === "PUBLISHED" ? "Perbarui" : "Publikasikan", status: "PUBLISHED" as const };
  })();

  /* ── Aksi ── */

  function setTitle(title: string) {
    const clean = title.replace(/\n/g, " ").slice(0, 160);
    update(autoSlug.current ? { title: clean, slug: slugifyTitle(clean) } : { title: clean });
  }

  async function runPrimary() {
    const { status } = primary;
    if (isLiveStatus(status)) {
      const { form: f } = save;
      const check = articleSchema.safeParse({ ...f, status });
      const problem = !check.success
        ? check.error.issues[0]
        : status === "SCHEDULED" && (!f.scheduledAt || (save.serverStatus !== "SCHEDULED" && new Date(f.scheduledAt) <= new Date()))
          ? { path: ["scheduledAt"], message: "Tentukan jadwal tayang yang belum lewat." }
          : null;
      if (problem) {
        save.setError(problem.message);
        if (!["title", "contentMarkdown"].includes(String(problem.path[0]))) setDrawer("pengaturan");
        return;
      }
      if (warnings.length > 0 && !(await confirm({ title: "Brand Copy Guard menemukan catatan", description: "Periksa dulu sebelum tayang. Tetap lanjutkan?", items: warnings, confirmLabel: "Tetap Lanjutkan" }))) return;
    } else if (!(await confirm({ title: primary.label === "Batalkan Jadwal" ? "Batalkan jadwal tayang?" : "Tarik artikel dari website?", description: "Artikel tidak akan tampil di website publik.", confirmLabel: primary.label, tone: "danger" }))) return;

    setCommitting(true);
    const ok = await save.commit(status);
    setCommitting(false);
    if (!ok) return;
    autoSlug.current = false;
    setNotice(status === "PUBLISHED" ? "Artikel tayang di website publik." : status === "SCHEDULED" ? "Jadwal tayang tersimpan." : "Artikel kembali menjadi draf.");
  }

  async function goBack() {
    if (await save.flush()) router.push("/articles");
  }

  function applyTemplate(t: ArticleTemplate, mode: "replace" | "append") {
    if (!editor) return;
    const doc = markdownToDoc(t.markdown);
    if (mode === "replace") editor.chain().focus().setContent(doc, { emitUpdate: true }).run();
    else editor.chain().focus().insertContentAt(editor.state.doc.content.size, doc.content ?? []).run();
    if (mode === "replace") update({ category: t.category });
    setTemplate(null);
  }

  function chooseTemplate(t: ArticleTemplate) {
    if (form.contentMarkdown.trim()) setTemplate(t);
    else applyTemplate(t, "replace");
  }

  function insertImages(kind: "image" | "gallery" | "cover", images: PickedImage[]) {
    setMedia(null);
    if (kind === "cover") {
      update({ coverImageUrl: images[0].src, coverAlt: images[0].alt, coverPosition: "center" });
      return;
    }
    const node: DocNode =
      kind === "gallery"
        ? { type: "imageGallery", attrs: { images: images.map(({ src, alt }) => ({ src, alt })) } }
        : figure(images[0]);
    editor?.chain().focus().insertContent(node).run();
  }

  const insertCallout = (tone: CalloutTone) => {
    editor?.chain().focus().insertContent(calloutNode(tone, tone === "amber" ? "Perhatian: " : "Info: ")).run();
  };

  /* ── Tampilan ── */

  if (preview) {
    return (
      <div className="kk-editor min-h-screen">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--ke-line)] bg-[color-mix(in_srgb,var(--ke-bg)_85%,transparent)] px-3 backdrop-blur-md">
          <button type="button" onClick={() => setPreview(null)} className={barButton}>
            <ArrowLeft className="h-4 w-4" /> Kembali ke Editor
          </button>
          <div role="group" aria-label="Ukuran pratinjau" className="flex gap-0.5">
            {(
              [
                ["desktop", "Desktop", Monitor],
                ["mobile", "Mobile", Smartphone],
              ] as const
            ).map(([id, label, Icon]) => (
              <button key={id} type="button" aria-pressed={preview === id} onClick={() => setPreview(id)} className={cn(barButton, preview === id && "bg-[var(--ke-tint)] text-[var(--ke-accent)]")}>
                <Icon className="h-4 w-4" /> <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </header>
        <div data-preview={preview} className={cn("mx-auto bg-white", preview === "mobile" && "my-6 w-[390px] max-w-full overflow-hidden rounded-[28px] border border-[var(--ke-line)] shadow-xl")}>
          <ArticlePreview
            mobile={preview === "mobile"}
            data={{
              ...form,
              coverImageUrl: form.coverImageUrl || null,
              externalMediaName: form.externalMediaName.trim() || null,
              externalMediaUrl: form.externalMediaUrl.trim() || null,
              readTimeMinutes: estimateReadTime(form.contentMarkdown),
              publishedAt: article?.publishedAt ?? form.scheduledAt,
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="kk-editor min-h-screen" data-article-editor="">
      {confirmDialog}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-[var(--ke-line)] bg-[color-mix(in_srgb,var(--ke-bg)_85%,transparent)] px-2 backdrop-blur-md sm:gap-1.5 sm:px-3">
        <button type="button" onClick={() => void goBack()} aria-label="Kembali ke daftar artikel" title="Daftar artikel" className={barButton}>
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={() => setPanel(panel ? null : "template")} aria-label="Buka panel" className={cn(barButton, "lg:hidden")}>
          <PanelLeft className="h-[18px] w-[18px]" />
        </button>
        <input
          value={form.title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Artikel tanpa judul"
          aria-label="Judul draf"
          disabled={locked}
          className="hidden h-9 min-w-0 max-w-[340px] flex-1 truncate rounded-[9px] bg-transparent px-2 font-heading text-[14px] font-bold tracking-[-0.01em] text-[var(--ke-ink)] outline-none placeholder:text-[var(--ke-muted)] hover:bg-[var(--ke-tint)] focus:bg-[var(--ke-tint)] sm:block"
        />
        <span
          role="status"
          data-save-state={save.state}
          className={cn(
            "min-w-0 truncate whitespace-nowrap px-1 text-[12px] text-[var(--ke-muted)]",
            ["error", "conflict", "local"].includes(save.state) && "font-semibold text-[var(--ke-amber)]"
          )}
        >
          {SAVE_LABEL[save.state]}
        </span>
        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            aria-label="Panduan editor"
            title="Panduan editor"
            data-onboarding-help=""
            onClick={() => setTour((t) => ({ mode: onboardingStatus.completed || !locked ? "replay" : "gate", key: (t?.key ?? 0) + 1 }))}
            className={barButton}
          >
            <CircleHelp className="h-4 w-4" /> <span className="hidden xl:inline">Panduan</span>
          </button>
          <button type="button" aria-label="Urungkan" title="Urungkan" disabled={!history?.undo} onClick={() => editor?.chain().focus().undo().run()} className={barButton}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Ulangi" title="Ulangi" disabled={!history?.redo} onClick={() => editor?.chain().focus().redo().run()} className={barButton}>
            <Redo2 className="h-4 w-4" />
          </button>
          <div data-onboarding-target="seo-and-publish" className="flex items-center gap-0.5 rounded-[12px] sm:gap-1">
          <button type="button" aria-label="Pratinjau" onClick={() => setPreview("desktop")} className={barButton}>
            <Eye className="h-4 w-4" /> <span className="hidden md:inline">Pratinjau</span>
          </button>
          <button
            type="button"
            aria-label="Pengaturan"
            aria-expanded={drawer !== null}
            onClick={() => setDrawer(drawer ? null : "pengaturan")}
            className={cn(barButton, drawer && "bg-[var(--ke-tint)] text-[var(--ke-accent)]")}
          >
            <SlidersHorizontal className="h-4 w-4" /> <span className="hidden md:inline">Pengaturan</span>
          </button>
          <button
            type="button"
            data-primary-action=""
            disabled={committing || locked}
            onClick={() => void runPrimary()}
            className={cn(
              "ml-1 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold text-white transition-colors disabled:opacity-60 sm:px-4",
              isLiveStatus(primary.status) ? "bg-[#0F4C3A] hover:bg-[#0B3B2D]" : "bg-[#B45309] hover:bg-[#92400E]"
            )}
          >
            {committing && <Loader2 className="h-4 w-4 animate-spin" />}
            {primary.label}
          </button>
          </div>
        </div>
      </header>

      <div className="flex items-start">
        <LeftPanel
          tab={panel}
          onTab={setPanel}
          warnings={warnings}
          usedMarkdown={`${form.contentMarkdown}\n${form.coverImageUrl}`}
          assetVersion={assetVersion}
          onTemplate={chooseTemplate}
          onInsertAsset={(a) => insertImages("image", [{ src: a.url, alt: altFromFileName(a.name), caption: "" }])}
          onInsertCallout={insertCallout}
        />

        <main className="min-w-0 flex-1 px-3 pb-24 pt-5 sm:px-6 sm:pt-8">
          <div className="mx-auto max-w-[760px]">
            {(save.error || notice || save.state === "local") && (
              <div
                role={save.error ? "alert" : "status"}
                className={cn(
                  "mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] px-4 py-3 text-[13px] font-medium",
                  save.error ? "bg-[#FEF6E7] text-[#92400E]" : "bg-[#EEF5F2] text-[#0F4C3A]"
                )}
              >
                <span className="min-w-0 flex-1">
                  {save.error ?? notice ?? "Perubahan tersimpan di perangkat ini dan belum tampil di website."}
                </span>
                {save.state === "conflict" && (
                  <>
                    <button type="button" className="font-semibold underline" onClick={save.discardLocal}>Muat versi terbaru</button>
                    <button type="button" className="font-semibold underline" onClick={() => void save.overwrite()}>Timpa dengan versi saya</button>
                  </>
                )}
                {save.state === "error" && (
                  <button type="button" className="font-semibold underline" onClick={() => void save.flush()}>Coba simpan lagi</button>
                )}
                {save.state === "local" && !save.error && (
                  <button type="button" className="font-semibold underline" onClick={() => void confirm({ title: "Buang perubahan yang belum tayang?", description: "Isi kembali ke versi terakhir yang tersimpan di server.", confirmLabel: "Buang Perubahan", tone: "danger" }).then((ok) => ok && save.discardLocal())}>
                    Buang perubahan
                  </button>
                )}
                {save.serverStatus === "PUBLISHED" && save.state === "saved" && !save.error && (
                  <a href={publicArticleUrl(save.liveSlug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline">
                    Lihat di web <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            {warnings.length > 0 && panel !== "brand" && (
              <button type="button" onClick={() => setPanel("brand")} data-brand-notice="" className="mb-4 flex w-full items-center gap-2 px-1 text-left text-[13px] font-semibold text-[var(--ke-amber)]">
                <AlertTriangle className="h-4 w-4 shrink-0" /> {warnings.length} hal perlu dicek di Brand Copy Guard
              </button>
            )}

            <div className="kk-sheet px-5 py-6 sm:px-8 sm:py-10" data-onboarding-target="editor-canvas">
              <CoverBanner
                url={form.coverImageUrl}
                alt={form.coverAlt}
                position={form.coverPosition}
                onPick={() => setMedia({ kind: "cover" })}
                onAlt={(coverAlt) => update({ coverAlt })}
                onPosition={(coverPosition) => update({ coverPosition })}
                onRemove={() => update({ coverImageUrl: "", coverAlt: "", coverPosition: "center" })}
              />
              <TitleField value={form.title} onChange={setTitle} onEnter={() => editor?.commands.focus("start")} disabled={locked} />
              <EditorContent editor={editor} className="mt-5" />
            </div>
            <p className="mt-3 px-1 text-[12px] tabular-nums text-[var(--ke-muted)]" data-article-readtime="">
              {words} kata, sekitar {estimateReadTime(form.contentMarkdown)} menit baca
            </p>
          </div>
        </main>

        {drawer && (
          <SettingsDrawer
            tab={drawer}
            onTab={setDrawer}
            onClose={() => setDrawer(null)}
            form={form}
            update={update}
            onSlug={(slug) => {
              autoSlug.current = slug === "";
              update({ slug });
            }}
            authors={authors}
            canFeature={permissions.feature}
            articleId={save.id}
          />
        )}
      </div>

      {editor && (
        <>
          <BlockControls editor={editor} />
          <FloatingToolbar editor={editor} />
          <TableToolbar editor={editor} />
          <SlashMenu store={slash} />
        </>
      )}

      <MediaDialog
        request={media}
        onClose={() => {
          setMedia(null);
          editor?.commands.focus();
        }}
        onImages={insertImages}
        onVideo={(videoId) => {
          setMedia(null);
          editor?.chain().focus().insertContent({ type: "videoEmbed", attrs: { videoId } }).run();
        }}
        onUploaded={() => setAssetVersion((v) => v + 1)}
      />

      {tour && (
        <OnboardingTour
          key={tour.key}
          mode={tour.mode}
          isSuperAdmin={onboardingStatus.isSuperAdmin}
          onStep={tourStep}
          onCompleted={onboardingDone}
          onClose={endTour}
          onResetSelf={onboardingStatus.isSuperAdmin ? resetOnboarding : undefined}
        />
      )}

      {toast && (
        <div
          role="status"
          data-editor-toast=""
          className="fixed bottom-5 left-1/2 z-[95] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-[14px] border border-[rgba(15,76,58,0.10)] bg-white px-4 py-3 text-[13px] font-semibold text-[#0F4C3A] shadow-[0_12px_32px_-12px_rgba(15,31,26,0.3)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      <Dialog open={template !== null} onOpenChange={(open) => !open && setTemplate(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kanvas sudah terisi</DialogTitle>
            <DialogDescription>
              Pakai template &ldquo;{template?.name}&rdquo; dengan mengganti isi sekarang, atau tambahkan di akhir artikel?
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="plain" shape="roundedRect" onClick={() => setTemplate(null)}>Batal</Button>
            <Button type="button" variant="gray" shape="roundedRect" onClick={() => template && applyTemplate(template, "append")}>Tambahkan di akhir</Button>
            <Button type="button" shape="roundedRect" onClick={() => template && applyTemplate(template, "replace")}>Ganti isi</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const figure = (img: PickedImage): DocNode => ({ type: "figureImage", attrs: { ...img } });

const imageFiles = (data: DataTransfer | null) => Array.from(data?.files ?? []).filter((f) => f.type.startsWith("image/"));

function TitleField({ value, onChange, onEnter, disabled }: { value: string; onChange: (v: string) => void; onEnter: () => void; disabled?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Tinggi mengikuti isi; dihitung ulang saat lebar lembar berubah (panel dibuka/ditutup).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onEnter();
        }
      }}
      placeholder="Judul artikel"
      aria-label="Judul artikel"
      data-title-field=""
      disabled={disabled}
      className="mt-6 block w-full resize-none overflow-hidden bg-transparent font-heading text-[30px] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ke-ink)] outline-none placeholder:text-[color:color-mix(in_srgb,var(--ke-muted)_60%,transparent)] sm:text-[38px]"
    />
  );
}

const coverButton = "rounded-[9px] bg-white/95 px-2.5 py-1.5 text-[12.5px] font-semibold text-[#18221F] shadow-sm hover:bg-white";

function CoverBanner({
  url,
  alt,
  position,
  onPick,
  onAlt,
  onPosition,
  onRemove,
}: {
  url: string;
  alt: string;
  position: string;
  onPick: () => void;
  onAlt: (v: string) => void;
  onPosition: (v: string) => void;
  onRemove: () => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url) {
    return (
      <button
        type="button"
        onClick={onPick}
        data-cover-empty=""
        className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:color-mix(in_srgb,var(--ke-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--ke-tint)_60%,transparent)] text-[var(--ke-accent)] hover:bg-[var(--ke-tint)]"
      >
        <ImagePlus className="h-6 w-6" strokeWidth={1.7} />
        <span className="text-[14px] font-semibold">Tambah gambar sampul</span>
        <span className="text-[12.5px] text-[var(--ke-muted)]">Rasio 16:9</span>
      </button>
    );
  }
  return (
    <div data-cover="">
      <div className="group relative overflow-hidden rounded-2xl bg-[var(--ke-tint)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={alt} onError={() => setFailedUrl(url)} style={{ objectPosition: `center ${position}` }} className="aspect-[16/9] w-full object-cover" />
        {failedUrl === url && <p className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-[var(--ke-amber)]">Gambar tidak bisa dimuat. Ganti gambarnya.</p>}
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1.5 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
          <button type="button" onClick={onPick} className={coverButton}>Ganti Gambar</button>
          <div role="group" aria-label="Posisi vertikal" className="flex rounded-[9px] bg-white/95 p-0.5 shadow-sm">
            {COVER_POSITIONS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={position === p.value}
                onClick={() => onPosition(p.value)}
                className={cn("rounded-[7px] px-2 py-1 text-[12px] font-semibold text-[#4A5D57]", position === p.value && "bg-[#0F4C3A] text-white")}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onRemove} aria-label="Hapus gambar sampul" className={cn(coverButton, "ml-auto text-rose-700")}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      <input
        value={alt}
        onChange={(e) => onAlt(e.target.value)}
        placeholder="Alt Text (SEO): jelaskan isi gambar sampul"
        aria-label="Alt text gambar sampul"
        maxLength={200}
        className="mt-2 w-full rounded-[8px] bg-transparent px-1 py-1 text-[13px] text-[var(--ke-muted)] outline-none placeholder:text-[color:color-mix(in_srgb,var(--ke-muted)_70%,transparent)] focus:text-[var(--ke-ink)]"
      />
    </div>
  );
}
