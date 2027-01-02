import { authHeadersFromToken, getAccessTokenSync, getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const TEACHER_DASHBOARD_STALE_MS = 30 * 1000;

export interface TeacherDashboardCacheEntry {
  students: unknown[];
  classes: unknown[];
  at: number;
}

let cache: TeacherDashboardCacheEntry | null = null;
let cacheOwnerUserId: string | null = null;
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getTeacherDashboardCacheGeneration(): number {
  return cacheGeneration;
}

export function isTeacherDashboardCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekTeacherDashboardCache(userId: string | null): TeacherDashboardCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isTeacherDashboardCacheFresh(now = Date.now()): boolean {
  return !!cache && !cacheInvalidated && now - cache.at < TEACHER_DASHBOARD_STALE_MS;
}

export function getTeacherDashboardCache(now = Date.now()): TeacherDashboardCacheEntry | null {
  if (!isTeacherDashboardCacheFresh(now)) return null;
  const uid = getUserIdSync();
  return peekTeacherDashboardCache(uid);
}

export function setTeacherDashboardCacheIfCurrent(
  userId: string,
  data: Omit<TeacherDashboardCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

export function setTeacherDashboardCache(
  userId: string,
  data: Omit<TeacherDashboardCacheEntry, "at">
): void {
  setTeacherDashboardCacheIfCurrent(userId, data, cacheGeneration);
}

export function invalidateTeacherDashboardCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

export function clearTeacherDashboardCache(): void {
  cache = null;
  cacheOwnerUserId = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmTeacherDashboard(): Promise<void> {
  if (getTeacherDashboardCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const gen = cacheGeneration;
  const [studentsRes, classesRes] = await Promise.all([
    fetch("/api/teacher/students", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
    fetch("/api/teacher/classes", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
  ]);

  if (!isTeacherDashboardCacheGenerationCurrent(gen)) return;

  setTeacherDashboardCacheIfCurrent(
    userId,
    {
      students: Array.isArray(studentsRes) ? studentsRes : [],
      classes: Array.isArray(classesRes) ? classesRes : [],
    },
    gen
  );
}