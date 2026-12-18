import React from "react";
import { auth } from "@/auth";
import { PublicShowcase } from "@/components/public/public-showcase";

export const dynamic = "force-dynamic";

export default async function TentangPage() {
  const session = await auth();
  const isAuthenticated = Boolean(session?.user?.claimed && session?.user?.id);
  return <PublicShowcase isAuthenticated={isAuthenticated} />;
}
