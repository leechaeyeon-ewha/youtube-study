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
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getTeacherClassesCacheGeneration(): number {
  return cacheGeneration;
}

export function isTeacherClassesCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekTeacherClassesCache(userId: string | null): TeacherClassesCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isTeacherClassesCacheFresh(now = Date.now()): boolean {
  return !!cache && !cacheInvalidated && now - cache.at < TEACHER_CLASSES_STALE_MS;
}

export function getTeacherClassesCache(now = Date.now()): TeacherClassesCacheEntry | null {
  if (!isTeacherClassesCacheFresh(now)) return null;
  const uid = getUserIdSync();
  return peekTeacherClassesCache(uid);
}

export function setTeacherClassesCacheIfCurrent(
  userId: string,
  data: Omit<TeacherClassesCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

export function setTeacherClassesCache(
  userId: string,
  data: Omit<TeacherClassesCacheEntry, "at">
): void {
  setTeacherClassesCacheIfCurrent(userId, data, cacheGeneration);
}

export function invalidateTeacherClassesCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

export function clearTeacherClassesCache(): void {
  cache = null;
  cacheOwnerUserId = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmTeacherClasses(): Promise<void> {
  if (getTeacherClassesCache() || !supabase) return;

  const h = authHeadersFromToken(getAccessTokenSync());
  if (!h.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const gen = cacheGeneration;
  const [studentsRes, classesRes] = await Promise.all([
    fetch("/api/teacher/students", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
    fetch("/api/teacher/classes", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
  ]);

  if (!isTeacherClassesCacheGenerationCurrent(gen)) return;

  setTeacherClassesCacheIfCurrent(
    userId,
    {
      students: Array.isArray(studentsRes) ? studentsRes : [],
      classes: Array.isArray(classesRes) ? classesRes : [],
    },
    gen
  );
}