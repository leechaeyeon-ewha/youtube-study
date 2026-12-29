import { authHeadersFromToken, getAccessTokenSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

export const ADMIN_DASHBOARD_CACHE_TTL_MS = 30 * 1000;

export interface AdminDashboardCacheEntry {
  students: unknown[];
  teachers: unknown[];
  classes: unknown[];
  at: number;
}

let cache: AdminDashboardCacheEntry | null = null;

export function getAdminDashboardCache(now = Date.now()): AdminDashboardCacheEntry | null {
  if (cache && now - cache.at < ADMIN_DASHBOARD_CACHE_TTL_MS) return cache;
  return null;
}

export function setAdminDashboardCache(
  data: Omit<AdminDashboardCacheEntry, "at">
): void {
  cache = { ...data, at: Date.now() };
}

export function clearAdminDashboardCache(): void {
  cache = null;
}

export async function warmAdminDashboard(): Promise<void> {
  if (getAdminDashboardCache() || !supabase) return;

  const authHeaders = authHeadersFromToken(getAccessTokenSync());
  if (!authHeaders.Authorization) return;

  const [bootstrapRes, classesRes] = await Promise.all([
    fetch("/api/admin/dashboard-bootstrap", { headers: authHeaders, cache: "no-store" }),
    supabase.from("classes").select("id, title").order("title"),
  ]);

  if (!bootstrapRes.ok) return;

  const bootstrap = (await bootstrapRes.json()) as {
    students?: unknown[];
    teachers?: unknown[];
  };

  setAdminDashboardCache({
    students: Array.isArray(bootstrap.students) ? bootstrap.students : [],
    teachers: Array.isArray(bootstrap.teachers) ? bootstrap.teachers : [],
    classes: classesRes.error ? [] : (classesRes.data ?? []),
  });
}