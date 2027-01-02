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

export function peekTeacherDashboardCache(userId: string | null): TeacherDashboardCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isTeacherDashboardCacheFresh(now = Date.now()): boolean {
  return !!cache && now - cache.at < TEACHER_DASHBOARD_STALE_MS;
}

export function getTeacherDashboardCache(now = Date.now()): TeacherDashboardCacheEntry | null {
  const uid = getUserIdSync();
  const peeked = peekTeacherDashboardCache(uid);
  if (!peeked) return null;
  if (now - peeked.at >= TEACHER_DASHBOARD_STALE_MS) return null;
  return peeked;
}

export function setTeacherDashboardCache(
  userId: string,
  data: Omit<TeacherDashboardCacheEntry, "at">
): void {
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
}

export function clearTeacherDashboardCache(): void {
  cache = null;
  cacheOwnerUserId = null;
}

export async function warmTeacherDashboard(): Promise<void> {
  if (getTeacherDashboardCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const [studentsRes, classesRes] = await Promise.all([
    fetch("/api/teacher/students", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
    fetch("/api/teacher/classes", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
  ]);

  setTeacherDashboardCache(userId, {
    students: Array.isArray(studentsRes) ? studentsRes : [],
    classes: Array.isArray(classesRes) ? classesRes : [],
  });
}