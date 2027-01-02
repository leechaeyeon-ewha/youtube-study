import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ASSIGNMENT_SELECT_STUDENT_LIST,
  ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION,
} from "@/lib/assignments";
import { getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

const CACHE_KEY = "youtube_study_student_assignments_v3";
/** last_position·videos.duration_sec 반영 후 캐시 스키마 (과목 칸 없음) */
const CACHE_SCHEMA = 1;

const LEGACY_CACHE_KEYS = [
  "youtube_study_student_assignments_v1",
  "youtube_study_student_assignments_v2",
] as const;

/** focus·pageshow 백그라운드 재조회 최소 간격 */
export const STUDENT_ASSIGNMENTS_CACHE_TTL_MS = 45 * 1000;

interface CacheEntry {
  userId: string;
  list: unknown[];
  at: number;
  schema?: number;
}

function clearLegacyAssignmentCaches(): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of LEGACY_CACHE_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

/** 로그아웃·계정 전환 시 학생 배정 sessionStorage 캐시 제거 */
export function clearStudentAssignmentsCache(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(CACHE_KEY);
    clearLegacyAssignmentCaches();
  } catch {
    // ignore
  }
}

/** @deprecated clearStudentAssignmentsCache 사용 */
export function invalidateStudentAssignmentsCache(): void {
  clearStudentAssignmentsCache();
}

function parseCacheEntry(raw: string): CacheEntry | null {
  try {
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed?.userId || !Array.isArray(parsed.list)) return null;
    if (parsed.schema !== CACHE_SCHEMA) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 화면에 먼저 보여 줄 저장 목록 (TTL 없음, userId 일치 시만) */
export function readStudentAssignmentsCache(userId: string): unknown[] | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = parseCacheEntry(raw);
    if (!parsed || parsed.userId !== userId) return null;
    return parsed.list;
  } catch {
    return null;
  }
}

function writeCache(userId: string, list: unknown[]): void {
  if (typeof window === "undefined") return;
  try {
    const entry: CacheEntry = { userId, list, at: Date.now(), schema: CACHE_SCHEMA };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry));
    clearLegacyAssignmentCaches();
  } catch {
    // ignore quota errors
  }
}

function isDurationSecColumnError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("duration_sec") &&
    (m.includes("does not exist") || m.includes("could not find") || m.includes("column"))
  );
}

/** 항상 네트워크에서 받아 sessionStorage에 저장 */
export async function fetchStudentAssignmentsListFromNetwork(
  client: SupabaseClient,
  userId: string
): Promise<{
  data: unknown[] | null;
  error: { message: string } | null;
}> {
  const primary = await client
    .from("assignments")
    .select(ASSIGNMENT_SELECT_STUDENT_LIST)
    .eq("user_id", userId)
    .is("videos.deleted_at", null);

  let list: unknown[] | null = primary.data;
  let fetchError = primary.error;

  if (fetchError && isDurationSecColumnError(fetchError.message)) {
    const fallback = await client
      .from("assignments")
      .select(ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION)
      .eq("user_id", userId)
      .is("videos.deleted_at", null);
    list = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError) {
    return { data: null, error: { message: fetchError.message } };
  }

  const rows = list ?? [];
  writeCache(userId, rows);
  return { data: rows, error: null };
}

export async function fetchStudentAssignmentsList(
  supabaseClient: SupabaseClient,
  userId: string,
  options?: { force?: boolean }
): Promise<{
  data: unknown[] | null;
  error: { message: string } | null;
  fromCache: boolean;
}> {
  if (!options?.force) {
    const cached = readStudentAssignmentsCache(userId);
    if (cached) {
      return { data: cached, error: null, fromCache: true };
    }
  }

  const { data, error } = await fetchStudentAssignmentsListFromNetwork(supabaseClient, userId);
  return { data, error, fromCache: false };
}

/** hover prefetch */
export async function warmStudentAssignmentsList(): Promise<void> {
  if (!supabase) return;
  const userId = getUserIdSync();
  if (!userId) return;
  const cached = readStudentAssignmentsCache(userId);
  if (cached) {
    void fetchStudentAssignmentsListFromNetwork(supabase, userId);
    return;
  }
  await fetchStudentAssignmentsListFromNetwork(supabase, userId);
}