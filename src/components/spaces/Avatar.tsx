"use client";
import { cn } from "@/lib/utils";

const sizes = {
  xs: "w-6 h-6 text-[9px]",
  sm: "w-8 h-8 text-[11px]",
  md: "w-10 h-10 text-sm",
  lg: "w-14 h-14 text-base",
  xl: "w-20 h-20 text-xl",
};

interface AvatarProps {
  initials: string;
  color: string;
  size?: keyof typeof sizes;
  className?: string;
  ring?: boolean;
}

export function Avatar({ initials, color, size = "md", className, ring }: AvatarProps) {
  return (
    <div
      className={cn("rounded-full flex items-center justify-center font-semibold shrink-0 select-none", sizes[size], className)}
      style={{
        backgroundColor: color + "28",
        color,
        ...(ring ? { outline: `2px solid ${color}60`, outlineOffset: "2px" } : {}),
      }}
    >
      {initials}
    </div>
  );
}
