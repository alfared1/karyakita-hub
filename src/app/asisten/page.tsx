import type { Metadata } from "next";
import { AiWorkspace } from "@/components/ai-workspace/AiWorkspace";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Asisten AI — KaryaKita Hub" };

export default async function AsistenPage() {
  const { user } = await requirePageContext();
  return (
    <AiWorkspace
      user={{ id: user.id, name: user.name, role: user.role, division: user.division, avatarColor: user.avatarColor, isCoFounder: !!user.isCoFounder }}
    />
  );
}
