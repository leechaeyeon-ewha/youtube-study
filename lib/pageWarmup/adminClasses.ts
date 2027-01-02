import { authHeadersFromToken, getAccessTokenSync, getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";
import { fetchAllClasses, fetchAllVideosWithCoursesBasic } from "@/lib/supabasePaginatedFetch";

export const ADMIN_CLASSES_STALE_MS = 30 * 1000;

export interface AdminClassesCacheEntry {
  students: unknown[];
  classes: unknown[];
  courseGroups: unknown[];
  at: number;
}

let cache: AdminClassesCacheEntry | null = null;
let cacheOwnerUserId: string | null = null;

export function peekAdminClassesCache(userId: string | null): AdminClassesCacheEntry | null {
  if (!userId || !cache || cacheOwnerUserId !== userId) return null;
  return cache;
}

export function isAdminClassesCacheFresh(now = Date.now()): boolean {
  return !!cache && now - cache.at < ADMIN_CLASSES_STALE_MS;
}

export function getAdminClassesCache(now = Date.now()): AdminClassesCacheEntry | null {
  const uid = getUserIdSync();
  const peeked = peekAdminClassesCache(uid);
  if (!peeked) return null;
  if (now - peeked.at >= ADMIN_CLASSES_STALE_MS) return null;
  return peeked;
}

export function setAdminClassesCache(userId: string, data: Omit<AdminClassesCacheEntry, "at">): void {
  cacheOwnerUserId = userId;
  cache = { ...data, at: Date.now() };
}

export function clearAdminClassesCache(): void {
  cache = null;
  cacheOwnerUserId = null;
}

export async function warmAdminClasses(): Promise<void> {
  if (getAdminClassesCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const userId = getUserIdSync();
  if (!userId) return;

  const [studentsRes, classesResult, videosResult] = await Promise.all([
    fetch("/api/admin/students", { headers: authHeaders }),
    fetchAllClasses(supabase, "id, title"),
    fetchAllVideosWithCoursesBasic(supabase),
  ]);

  if (!studentsRes.ok || classesResult.error) {
    return;
  }

  const studentsJson = (await studentsRes.json()) as unknown;
  const studentsList = Array.isArray(studentsJson) ? studentsJson : [];
  const nextClasses = classesResult.data ?? [];

  let nextGroups: unknown[] = [];
  if (!videosResult.error && videosResult.data) {
    const list = videosResult.data as {
      course_id?: string | null;
      courses?: { id: string; title: string } | { id: string; title: string }[] | null;
    }[];
    const normalized = list.map((row) => ({
      ...row,
      courses: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses ?? null,
    }));
    const byCourse = new Map<string | null, typeof normalized>();
    for (const v of normalized) {
      const cid = v.course_id ?? null;
      if (!byCourse.has(cid)) byCourse.set(cid, []);
      byCourse.get(cid)!.push(v);
    }
    const groups: { courseId: string | null; courseTitle: string; videos: typeof normalized }[] = [];
    byCourse.forEach((videos, courseId) => {
      const courseTitle = videos[0]?.courses?.title ?? "기타 영상";
      groups.push({ courseId, courseTitle, videos });
    });
    groups.sort((a, b) => {
      if (a.courseId == null) return 1;
      if (b.courseId == null) return -1;
      return a.courseTitle.localeCompare(b.courseTitle);
    });
    nextGroups = groups;
  }

  setAdminClassesCache(userId, {
    students: studentsList,
    classes: nextClasses,
    courseGroups: nextGroups,
  });
}