import { SEED_ITEMS, SEED_MATCH_ALERTS } from "../data/seedItems";
import type { CommunityItem, MatchAlert } from "../types";

const ITEMS_KEY = "lfd_community_items_v1";
const MATCHES_KEY = "lfd_match_alerts_v1";

export function loadCommunityItems(): CommunityItem[] {
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    if (!raw) {
      localStorage.setItem(ITEMS_KEY, JSON.stringify(SEED_ITEMS));
      return SEED_ITEMS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_ITEMS;
  } catch {
    return SEED_ITEMS;
  }
}

export function saveCommunityItems(items: CommunityItem[]): void {
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadMatchAlerts(): MatchAlert[] {
  try {
    const raw = localStorage.getItem(MATCHES_KEY);
    if (!raw) {
      localStorage.setItem(MATCHES_KEY, JSON.stringify(SEED_MATCH_ALERTS));
      return SEED_MATCH_ALERTS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_MATCH_ALERTS;
  } catch {
    return SEED_MATCH_ALERTS;
  }
}

export function saveMatchAlerts(alerts: MatchAlert[]): void {
  try {
    localStorage.setItem(MATCHES_KEY, JSON.stringify(alerts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetDemoBoard(): { items: CommunityItem[]; alerts: MatchAlert[] } {
  localStorage.setItem(ITEMS_KEY, JSON.stringify(SEED_ITEMS));
  localStorage.setItem(MATCHES_KEY, JSON.stringify(SEED_MATCH_ALERTS));
  return { items: SEED_ITEMS, alerts: SEED_MATCH_ALERTS };
}

export async function compressImageToDataUrl(file: File, maxDimension = 840): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatReadableDateTime(isoOrLocal: string): string {
  const date = new Date(isoOrLocal);
  if (Number.isNaN(date.getTime())) return isoOrLocal;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelativeTime(isoOrLocal: string): string {
  const date = new Date(isoOrLocal);
  if (Number.isNaN(date.getTime())) return "Recently";
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays <= 14) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function getDefaultLocalDateTimeInput(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}
