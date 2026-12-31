import { authHeadersFromToken, getAccessTokenSync } from "@/lib/auth/accessTokenStore";
import type { AssignSummaryEntry } from "@/lib/admin/aggregateAssignSummary";
import { supabase } from "@/lib/supabase";

export type { AssignSummaryEntry };

export const ADMIN_ASSIGN_CACHE_TTL_MS = 30 * 1000;

export interface AdminAssignCacheEntry {
  students: unknown[];
  teachers: unknown[];
  classes: unknown[];
  assignSummaryByUser: Record<string, AssignSummaryEntry>;
  at: number;
}

let cache: AdminAssignCacheEntry | null = null;

export function getAdminAssignCache(now = Date.now()): AdminAssignCacheEntry | null {
  if (cache && now - cache.at < ADMIN_ASSIGN_CACHE_TTL_MS) return cache;
  return null;
}

export function setAdminAssignCache(data: Omit<AdminAssignCacheEntry, "at">): void {
  cache = { ...data, at: Date.now() };
}

export function clearAdminAssignCache(): void {
  cache = null;
}

export async function warmAdminAssign(): Promise<void> {
  if (getAdminAssignCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const [studentsRes, teachersRes, summaryRes, classesRes] = await Promise.all([
    fetch("/api/admin/students?scope=assign", { headers: authHeaders, cache: "no-store" }),
    fetch("/api/admin/teachers", { headers: authHeaders, cache: "no-store" }),
    fetch("/api/admin/assign-summary", { headers: authHeaders, cache: "no-store" }),
    supabase.from("classes").select("id, title").order("title"),
  ]);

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

  setAdminAssignCache({
    students: Array.isArray(studentsJson) ? studentsJson : [],
    teachers: Array.isArray(teachersJson) ? teachersJson : [],
    classes: (classesRes.data ?? []) as unknown[],
    assignSummaryByUser: summaryJson.byUser ?? {},
  });
}