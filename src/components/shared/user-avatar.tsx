"use client";

import React, { useState } from "react";
import { cn, getTeamAvatarPath } from "@/lib/utils";

interface UserAvatarProps {
  name: string;
  avatarColor?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function UserAvatar({
  name,
  avatarColor = "#0F4C3A",
  size = "md",
  className,
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const avatarSrc = getTeamAvatarPath(name);

  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-[11px]"
      : size === "lg"
      ? "h-12 w-12 text-[16px]"
      : "h-9 w-9 text-[13px]";

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (avatarSrc && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarSrc}
        alt={name}
        onError={() => setImgError(true)}
        className={cn(
          "shrink-0 rounded-full object-cover ring-1 ring-black/[0.08]",
          sizeClass,
          className
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-heading font-semibold text-white ring-1 ring-black/[0.08]",
        sizeClass,
        className
      )}
      style={{ backgroundColor: avatarColor }}
      aria-label={name}
    >
      {initials || "K"}
    </span>
  );
}
