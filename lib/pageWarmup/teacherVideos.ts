import { authHeadersFromToken, getAccessTokenSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const TEACHER_VIDEOS_STALE_MS = 30 * 1000;

export interface TeacherVideosCacheEntry {
  videos: unknown[];
  students: unknown[];
  at: number;
}

let cache: TeacherVideosCacheEntry | null = null;
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getTeacherVideosCacheGeneration(): number {
  return cacheGeneration;
}

export function isTeacherVideosCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekTeacherVideosCache(): TeacherVideosCacheEntry | null {
  return cache;
}

export function isTeacherVideosCacheFresh(now = Date.now()): boolean {
  return !!cache && !cacheInvalidated && now - cache.at < TEACHER_VIDEOS_STALE_MS;
}

export function getTeacherVideosCache(now = Date.now()): TeacherVideosCacheEntry | null {
  if (!isTeacherVideosCacheFresh(now)) return null;
  return cache;
}

export function setTeacherVideosCacheIfCurrent(
  data: Omit<TeacherVideosCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

export function setTeacherVideosCache(data: Omit<TeacherVideosCacheEntry, "at">): void {
  setTeacherVideosCacheIfCurrent(data, cacheGeneration);
}

export function invalidateTeacherVideosCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

export function clearTeacherVideosCache(): void {
  cache = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmTeacherVideos(): Promise<void> {
  if (getTeacherVideosCache() || !supabase) return;

  const h = authHeadersFromToken(getAccessTokenSync());
  if (!h.Authorization) return;

  const gen = cacheGeneration;
  const [videosRes, studentsRes] = await Promise.all([
    fetch("/api/teacher/videos", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
    fetch("/api/teacher/students", { headers: h, cache: "no-store" }).then((r) =>
      r.ok ? r.json() : []
    ),
  ]);

  if (!isTeacherVideosCacheGenerationCurrent(gen)) return;

  setTeacherVideosCacheIfCurrent(
    {
      videos: Array.isArray(videosRes) ? videosRes : [],
      students: Array.isArray(studentsRes) ? studentsRes : [],
    },
    gen
  );
}