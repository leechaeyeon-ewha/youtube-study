import { authHeadersFromToken, getAccessTokenSync } from "@/lib/auth/accessTokenStore";
import type { AssignSummaryEntry } from "@/lib/admin/aggregateAssignSummary";
import { supabase } from "@/lib/supabase";

export type { AssignSummaryEntry };

export const ADMIN_ASSIGN_STALE_MS = 30 * 1000;

export interface AdminAssignCacheEntry {
  students: unknown[];
  teachers: unknown[];
  classes: unknown[];
  assignSummaryByUser: Record<string, AssignSummaryEntry>;
  at: number;
}

let cache: AdminAssignCacheEntry | null = null;
let cacheInvalidated = false;
let cacheGeneration = 0;

export function getAdminAssignCacheGeneration(): number {
  return cacheGeneration;
}

export function isAdminAssignCacheGenerationCurrent(generationAtFetchStart: number): boolean {
  return generationAtFetchStart === cacheGeneration;
}

export function peekAdminAssignCache(): AdminAssignCacheEntry | null {
  return cache;
}

export function isAdminAssignCacheFresh(now = Date.now()): boolean {
  return !!cache && !cacheInvalidated && now - cache.at < ADMIN_ASSIGN_STALE_MS;
}

export function getAdminAssignCache(now = Date.now()): AdminAssignCacheEntry | null {
  if (!isAdminAssignCacheFresh(now)) return null;
  return cache;
}

export function setAdminAssignCacheIfCurrent(
  data: Omit<AdminAssignCacheEntry, "at">,
  generationAtFetchStart: number
): boolean {
  if (generationAtFetchStart !== cacheGeneration) return false;
  cache = { ...data, at: Date.now() };
  cacheInvalidated = false;
  return true;
}

export function setAdminAssignCache(data: Omit<AdminAssignCacheEntry, "at">): void {
  setAdminAssignCacheIfCurrent(data, cacheGeneration);
}

export function invalidateAdminAssignCache(): void {
  cacheInvalidated = true;
  cacheGeneration += 1;
}

export function clearAdminAssignCache(): void {
  cache = null;
  cacheInvalidated = false;
  cacheGeneration += 1;
}

export async function warmAdminAssign(): Promise<void> {
  if (getAdminAssignCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const gen = cacheGeneration;
  const [studentsRes, teachersRes, summaryRes, classesRes] = await Promise.all([
    fetch("/api/admin/students?scope=assign", { headers: authHeaders, cache: "no-store" }),
    fetch("/api/admin/teachers", { headers: authHeaders, cache: "no-store" }),
    fetch("/api/admin/assign-summary", { headers: authHeaders, cache: "no-store" }),
    supabase.from("classes").select("id, title").order("title"),
  ]);

  if (!isAdminAssignCacheGenerationCurrent(gen)) return;
  if (!studentsRes.ok || !teachersRes.ok || !summaryRes.ok || classesRes.error) {
    return;
  }

  const studentsJson = (await studentsRes.json()) as unknown;
  const teachersJson = (await teachersRes.json()) as unknown;
  const summaryJson = (await summaryRes.json()) as {
    ok?: boolean;
    byUser?: Record<string, AssignSummaryEntry>;
  };

  if (summaryJson.ok === false) {
    return;
  }

  setAdminAssignCacheIfCurrent(
    {
      students: Array.isArray(studentsJson) ? studentsJson : [],
      teachers: Array.isArray(teachersJson) ? teachersJson : [],
      classes: (classesRes.data ?? []) as unknown[],
      assignSummaryByUser: summaryJson.byUser ?? {},
    },
    gen
  );
}