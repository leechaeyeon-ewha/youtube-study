import { authHeadersFromToken, getAccessTokenSync, getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const ADMIN_DASHBOARD_STALE_MS = 30 * 1000;

export interface AdminDashboardCacheEntry {
  students: unknown[];
  teachers: unknown[];
  classes: unknown[];
  at: number;
}

let cache: AdminDashboardCacheEntry | null = null;
let cacheOwnerUserId: string | null = null;
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getAdminDashboardCacheGeneration(): number {
  return cacheGeneration;
}

export function isAdminDashboardCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekAdminDashboardCache(userId: string | null): AdminDashboardCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isAdminDashboardCacheFresh(now = Date.now()): boolean {
  return (
    !!cache &&
    !cacheInvalidated &&
    now - cache.at < ADMIN_DASHBOARD_STALE_MS
  );
}

export function getAdminDashboardCache(now = Date.now()): AdminDashboardCacheEntry | null {
  if (!isAdminDashboardCacheFresh(now)) return null;
  const uid = getUserIdSync();
  return peekAdminDashboardCache(uid);
}

export function setAdminDashboardCacheIfCurrent(
  userId: string,
  data: Omit<AdminDashboardCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

/** @deprecated setAdminDashboardCacheIfCurrent 사용 */
export function setAdminDashboardCache(
  userId: string,
  data: Omit<AdminDashboardCacheEntry, "at">
): void {
  setAdminDashboardCacheIfCurrent(userId, data, cacheGeneration);
}

/** 저장 성공 후 — 데이터는 유지, 재조회 필요 표시 */
export function invalidateAdminDashboardCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

/** 로그아웃·계정 전환 */
export function clearAdminDashboardCache(): void {
  cache = null;
  cacheOwnerUserId = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmAdminDashboard(): Promise<void> {
  if (getAdminDashboardCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const gen = cacheGeneration;
  const [bootstrapRes, classesRes] = await Promise.all([
    fetch("/api/admin/dashboard-bootstrap", { headers: authHeaders, cache: "no-store" }),
    supabase.from("classes").select("id, title").order("title"),
  ]);

  if (!isAdminDashboardCacheGenerationCurrent(gen)) return;
  if (!bootstrapRes.ok) return;

  const bootstrap = (await bootstrapRes.json()) as {
    students?: unknown[];
    teachers?: unknown[];
  };

  setAdminDashboardCacheIfCurrent(
    userId,
    {
      students: Array.isArray(bootstrap.students) ? bootstrap.students : [],
      teachers: Array.isArray(bootstrap.teachers) ? bootstrap.teachers : [],
      classes: classesRes.error ? [] : (classesRes.data ?? []),
    },
    gen
  );
}