import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
  return token || null;
}

export async function authenticateUserFromRequest(req: Request): Promise<User | null> {
  const token = getBearerToken(req);
  if (!token || !supabaseUrl || !supabaseAnonKey) return null;
  const anon = createClient(supabaseUrl, supabaseAnonKey);
  const {
    data: { user },
  } = await anon.auth.getUser(token);
  return user ?? null;
}

export function createServiceSupabase(): SupabaseClient | null {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey);
}

export type WatchProgressRole = "student" | "teacher" | "admin";

export async function fetchProfileRoleForUser(
  service: SupabaseClient,
  userId: string
): Promise<{ role: string | null; error: string | null }> {
  const { data, error } = await service
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) return { role: null, error: error.message };
  return { role: data?.role ?? null, error: null };
}

export function isWatchProgressRole(role: string | null): role is WatchProgressRole {
  return role === "student" || role === "teacher" || role === "admin";
}

/** 진도·시청 API: student/teacher/admin 이 아니면 forbidden */
export async function ensureWatchProgressRole(
  service: SupabaseClient,
  userId: string
): Promise<"ok" | "forbidden" | "db_error"> {
  const { role, error } = await fetchProfileRoleForUser(service, userId);
  if (error) return "db_error";
  return isWatchProgressRole(role) ? "ok" : "forbidden";
}

export async function fetchOwnedAssignment<T extends string>(
  service: SupabaseClient,
  assignmentId: string,
  userId: string,
  select: T
): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
  const { data, error } = await service
    .from("assignments")
    .select(select)
    .eq("id", assignmentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  if (!data) return { data: null, error: "해당 과제를 찾을 수 없습니다." };
  return { data: data as Record<string, unknown>, error: null };
}

export async function updateOwnedAssignment(
  service: SupabaseClient,
  assignmentId: string,
  userId: string,
  payload: Record<string, unknown>,
  opts?: { lteProgressPercent?: number }
): Promise<{ rows: { id: string }[]; error: string | null }> {
  let query = service
    .from("assignments")
    .update(payload)
    .eq("id", assignmentId)
    .eq("user_id", userId);

  if (opts?.lteProgressPercent != null && Number.isFinite(opts.lteProgressPercent)) {
    query = query.lte("progress_percent", opts.lteProgressPercent);
  }

  const { data, error } = await query.select("id");
  if (error) return { rows: [], error: error.message };
  return { rows: (data ?? []) as { id: string }[], error: null };
}

export function videoDurationSecFromAssignmentRow(row: Record<string, unknown>): number | null {
  const videos = row.videos;
  const one = Array.isArray(videos) ? videos[0] : videos;
  if (!one || typeof one !== "object") return null;
  const raw = (one as { duration_sec?: number | null }).duration_sec;
  if (raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}