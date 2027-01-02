import { authHeadersFromToken, getAccessTokenSync, getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const TEACHER_CLASSES_STALE_MS = 30 * 1000;

export interface TeacherClassesCacheEntry {
  students: unknown[];
  classes: unknown[];
  at: number;
}

let cache: TeacherClassesCacheEntry | null = null;
let cacheOwnerUserId: string | null = null;

export function peekTeacherClassesCache(userId: string | null): TeacherClassesCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isTeacherClassesCacheFresh(now = Date.now()): boolean {
  return !!cache && now - cache.at < TEACHER_CLASSES_STALE_MS;
}

export function getTeacherClassesCache(now = Date.now()): TeacherClassesCacheEntry | null {
  const uid = getUserIdSync();
  const peeked = peekTeacherClassesCache(uid);
  if (!peeked) return null;
  if (now - peeked.at >= TEACHER_CLASSES_STALE_MS) return null;
  return peeked;
}

export function setTeacherClassesCache(
  userId: string,
  data: Omit<TeacherClassesCacheEntry, "at">
): void {
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
}

export function clearTeacherClassesCache(): void {
  cache = null;
  cacheOwnerUserId = null;
}

export async function warmTeacherClasses(): Promise<void> {
  if (getTeacherClassesCache() || !supabase) return;

  const h = authHeadersFromToken(getAccessTokenSync());
  if (!h.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const [studentsRes, classesRes] = await Promise.all([
    fetch("/api/teacher/students", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
    fetch("/api/teacher/classes", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
  ]);

  setTeacherClassesCache(userId, {
    students: Array.isArray(studentsRes) ? studentsRes : [],
    classes: Array.isArray(classesRes) ? classesRes : [],
  });
}