import { authHeadersFromToken, getAccessTokenSync, getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

/** 백그라운드 재조회 간격 — 표시용 캐시는 TTL 없이 유지 */
export const ADMIN_DASHBOARD_STALE_MS = 30 * 1000;

export interface AdminDashboardCacheEntry {
  students: unknown[];
  teachers: unknown[];
  classes: unknown[];
  at: number;
}

let cache: AdminDashboardCacheEntry | null = null;
let cacheOwnerUserId: string | null = null;

export function peekAdminDashboardCache(userId: string | null): AdminDashboardCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isAdminDashboardCacheFresh(now = Date.now()): boolean {
  return !!cache && now - cache.at < ADMIN_DASHBOARD_STALE_MS;
}

/** @deprecated warm-up 등 — 신선할 때만 반환 */
export function getAdminDashboardCache(now = Date.now()): AdminDashboardCacheEntry | null {
  const uid = getUserIdSync();
  const peeked = peekAdminDashboardCache(uid);
  if (!peeked) return null;
  if (now - peeked.at >= ADMIN_DASHBOARD_STALE_MS) return null;
  return peeked;
}

export function setAdminDashboardCache(
  userId: string,
  data: Omit<AdminDashboardCacheEntry, "at">
): void {
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
}

export function clearAdminDashboardCache(): void {
  cache = null;
  cacheOwnerUserId = null;
}

export async function warmAdminDashboard(): Promise<void> {
  if (getAdminDashboardCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const [bootstrapRes, classesRes] = await Promise.all([
    fetch("/api/admin/dashboard-bootstrap", { headers: authHeaders, cache: "no-store" }),
    supabase.from("classes").select("id, title").order("title"),
  ]);

  if (!bootstrapRes.ok) return;

  const bootstrap = (await bootstrapRes.json()) as {
    students?: unknown[];
    teachers?: unknown[];
  };

  setAdminDashboardCache(userId, {
    students: Array.isArray(bootstrap.students) ? bootstrap.students : [],
    teachers: Array.isArray(bootstrap.teachers) ? bootstrap.teachers : [],
    classes: classesRes.error ? [] : (classesRes.data ?? []),
  });
}