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

/** /student ↔ /student/playlist/[id] 이동 시 중복 SELECT 방지 */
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

/** 시청 종료·배정 변경 후 학생 목록 캐시 무효화 */
export function invalidateStudentAssignmentsCache(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(CACHE_KEY);
    clearLegacyAssignmentCaches();
  } catch {
    // ignore
  }
}

function readCache(userId: string): unknown[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (parsed.userId !== userId) return null;
    if (parsed.schema !== CACHE_SCHEMA) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    if (!Array.isArray(parsed.list)) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    if (!parsed.at || Date.now() - parsed.at > STUDENT_ASSIGNMENTS_CACHE_TTL_MS) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    return parsed.list;
  } catch {
    sessionStorage.removeItem(CACHE_KEY);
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

export async function fetchStudentAssignmentsList(
  supabase: SupabaseClient,
  userId: string,
  options?: { force?: boolean }
): Promise<{
  data: unknown[] | null;
  error: { message: string } | null;
  fromCache: boolean;
}> {
  if (!options?.force) {
    const cached = readCache(userId);
    if (cached) {
      return { data: cached, error: null, fromCache: true };
    }
  } else {
    clearLegacyAssignmentCaches();
  }

  const primary = await supabase
    .from("assignments")
    .select(ASSIGNMENT_SELECT_STUDENT_LIST)
    .eq("user_id", userId)
    .is("videos.deleted_at", null);

  let list: unknown[] | null = primary.data;
  let fetchError = primary.error;

  if (fetchError && isDurationSecColumnError(fetchError.message)) {
    const fallback = await supabase
      .from("assignments")
      .select(ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION)
      .eq("user_id", userId)
      .is("videos.deleted_at", null);
    list = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError) {
    return { data: null, error: { message: fetchError.message }, fromCache: false };
  }

  const rows = list ?? [];
  writeCache(userId, rows);
  return { data: rows, error: null, fromCache: false };
}

/** hover prefetch: sessionStorage 캐시를 미리 채움 (TTL hit 시 no-op) */
export async function warmStudentAssignmentsList(): Promise<void> {
  if (!supabase) return;
  const userId = getUserIdSync();
  if (!userId) return;
  await fetchStudentAssignmentsList(supabase, userId, { force: false });
}