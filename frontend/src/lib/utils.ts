import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency: string = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency || "USD"} ${(amount || 0).toFixed(2)}`;
  }
}

export function formatDateRange(start: string, end: string): string {
  if (!start || !end) return "Dates TBD";
  const s = new Date(start + "T00:00:00");
  const e = new Date(end + "T00:00:00");
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
  return `${s.toLocaleDateString("en-US", opts)} – ${e.toLocaleDateString("en-US", opts)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const CATEGORY_COLORS: Record<string, string> = {
  nature: "#0d9488",
  adventure: "#0284c7",
  landmark: "#6366f1",
  culture: "#d97706",
  restaurant: "#e11d48",
  hotel: "#7c3aed",
  transport: "#475569",
  city: "#0ea5e9",
  attraction: "#0d9488",
};

export const EXPENSE_CATEGORIES = [
  "accommodation",
  "transport",
  "food",
  "activities",
  "shopping",
  "other",
] as const;
