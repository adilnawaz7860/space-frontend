import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDistanceToNow(date: string | Date): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function stringToColor(str: string): string {
  const colors = [
    "#7C3AED", "#0891B2", "#059669", "#DC2626",
    "#D97706", "#DB2777", "#9333EA", "#0284C7",
    "#16A34A", "#EA580C", "#0D9488", "#6366F1",
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

// Safely extract _id from a user field that might be a string or object
export function getUserId(user: any): string {
  if (!user) return "";
  if (typeof user === "string") return user;
  return user._id?.toString() ?? user.id?.toString() ?? "";
}

// Safely extract display name
export function getDisplayName(user: any): string {
  if (!user) return "?";
  if (typeof user === "string") return user.slice(0, 8);
  return user.displayName ?? user.username ?? "Unknown";
}

// Safely extract username
export function getUsername(user: any): string {
  if (!user) return "";
  if (typeof user === "string") return "";
  return user.username ?? "";
}
