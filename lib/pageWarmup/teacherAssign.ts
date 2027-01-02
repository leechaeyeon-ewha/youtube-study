import { authHeadersFromToken, getAccessTokenSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const TEACHER_ASSIGN_STALE_MS = 30 * 1000;

export interface TeacherAssignCacheEntry {
  assignments: unknown[];
  students: unknown[];
  classes: unknown[];
  at: number;
}

let cache: TeacherAssignCacheEntry | null = null;
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getTeacherAssignCacheGeneration(): number {
  return cacheGeneration;
}

export function isTeacherAssignCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekTeacherAssignCache(): TeacherAssignCacheEntry | null {
  return cache;
}

export function isTeacherAssignCacheFresh(now = Date.now()): boolean {
  return !!cache && !cacheInvalidated && now - cache.at < TEACHER_ASSIGN_STALE_MS;
}

export function getTeacherAssignCache(now = Date.now()): TeacherAssignCacheEntry | null {
  if (!isTeacherAssignCacheFresh(now)) return null;
  return cache;
}

export function setTeacherAssignCacheIfCurrent(
  data: Omit<TeacherAssignCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

export function setTeacherAssignCache(data: Omit<TeacherAssignCacheEntry, "at">): void {
  setTeacherAssignCacheIfCurrent(data, cacheGeneration);
}

export function invalidateTeacherAssignCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

export function clearTeacherAssignCache(): void {
  cache = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmTeacherAssign(): Promise<void> {
  if (getTeacherAssignCache() || !supabase) return;

  const h = authHeadersFromToken(getAccessTokenSync());
  if (!h.Authorization) return;

  const gen = cacheGeneration;
  const [studentsRes, assignmentsRes, classesRes] = await Promise.all([
    fetch("/api/teacher/students", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
    fetch("/api/teacher/assignments-list", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
    fetch("/api/teacher/classes", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
  ]);

  if (!isTeacherAssignCacheGenerationCurrent(gen)) return;

  setTeacherAssignCacheIfCurrent(
    {
      students: Array.isArray(studentsRes) ? studentsRes : [],
      assignments: Array.isArray(assignmentsRes) ? assignmentsRes : [],
      classes: Array.isArray(classesRes) ? classesRes : [],
    },
    gen
  );
}