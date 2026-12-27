"use client";

import React, { useState } from "react";
import { ExternalLink } from "lucide-react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ParticipantsTab } from "@/components/academy/participants-tab";
import { PromptsTab, VideosTab } from "@/components/academy/content-tabs";
import { ACADEMY_PUBLIC_URL } from "@/lib/academy";
import type { AcademyPermissions, ParticipantItem, PromptItem, VideoItem } from "@/components/academy/types";

type Tab = "peserta" | "prompt" | "video";

export function AcademyCmsClient({
  participants,
  prompts,
  videos,
  permissions,
}: {
  participants: ParticipantItem[];
  prompts: PromptItem[];
  videos: VideoItem[];
  permissions: AcademyPermissions;
}) {
  // Buka tab yang paling relevan dengan peran pengguna.
  const [tab, setTab] = useState<Tab>(
    !permissions.manageParticipants && permissions.manageContent ? "prompt" : "peserta"
  );
  const pending = participants.filter((p) => p.status === "PENDING").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-1 overflow-x-auto px-1 pb-0.5" data-tour="academy-tabs">
          <SegmentedControl
            className="flex-nowrap whitespace-nowrap"
            value={tab}
            onChange={setTab}
            options={[
              { value: "peserta", label: pending ? `Peserta & Kode Akses (${pending})` : "Peserta & Kode Akses" },
              { value: "prompt", label: "Kelola Prompt Pack" },
              { value: "video", label: "Video Webinar & PDF" },
            ]}
          />
        </div>
        <a
          href={ACADEMY_PUBLIC_URL} data-tour="academy-public"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0F4C3A] hover:underline"
        >
          Lihat halaman publik
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
        </a>
      </div>

      <div data-tour="academy-content">
        {tab === "peserta" && <ParticipantsTab initial={participants} permissions={permissions} />}
        {tab === "prompt" && <PromptsTab initial={prompts} canManage={permissions.manageContent} />}
        {tab === "video" && <VideosTab initial={videos} canManage={permissions.manageContent} />}
      </div>
    </div>
  );
}
