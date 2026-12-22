"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import { AuthSessionGuard } from "@/components/auth/auth-session-guard";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <AuthSessionGuard />
      {children}
    </SessionProvider>
  );
}
