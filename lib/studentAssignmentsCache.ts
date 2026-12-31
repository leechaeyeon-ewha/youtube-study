import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ASSIGNMENT_SELECT_STUDENT_LIST,
  ASSIGNMENT_SELECT_STUDENT_LIST_LEGACY,
  ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION,
  ASSIGNMENT_SELECT_STUDENT_LIST_NO_SUBJECT,
} from "@/lib/assignments";
import { getUserIdSync } from "@/lib/auth/accessTokenStore";
import { supabase } from "@/lib/supabase";

const CACHE_KEY = "youtube_study_student_assignments_v2";
/** /student ↔ /student/playlist/[id] 이동 시 중복 SELECT 방지 */
export const STUDENT_ASSIGNMENTS_CACHE_TTL_MS = 45 * 1000;

interface CacheEntry {
  userId: string;
  list: unknown[];
  at: number;
}

/** 시청 종료·배정 변경 후 학생 목록 캐시 무효화 */
export function invalidateStudentAssignmentsCache(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(CACHE_KEY);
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
    const entry: CacheEntry = { userId, list, at: Date.now() };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // ignore quota errors
  }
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
  }

  function isMissingColumnError(message: string, column: string): boolean {
    const m = message.toLowerCase();
    const c = column.toLowerCase();
    return (
      m.includes(c) && (m.includes("does not exist") || m.includes("could not find") || m.includes("column"))
    );
  }

  const selectCandidates = [
    ASSIGNMENT_SELECT_STUDENT_LIST,
    ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION,
    ASSIGNMENT_SELECT_STUDENT_LIST_NO_SUBJECT,
    ASSIGNMENT_SELECT_STUDENT_LIST_LEGACY,
  ];

  let data: unknown[] | null = null;
  let lastError: { message: string } | null = null;

  for (const select of selectCandidates) {
    const result = await supabase
      .from("assignments")
      .select(select)
      .eq("user_id", userId)
      .is("videos.deleted_at", null);
    if (!result.error) {
      data = result.data ?? [];
      lastError = null;
      break;
    }
    lastError = { message: result.error.message };
    const msg = result.error.message;
    const canRetry =
      isMissingColumnError(msg, "duration_sec") || isMissingColumnError(msg, "subject");
    if (!canRetry) break;
  }

  if (lastError) {
    return { data: null, error: lastError, fromCache: false };
  }

  const list = data ?? [];
  writeCache(userId, list);
  return { data: list, error: null, fromCache: false };
}

/** hover prefetch: sessionStorage 캐시를 미리 채움 (TTL hit 시 no-op) */
export async function warmStudentAssignmentsList(): Promise<void> {
  if (!supabase) return;
  const userId = getUserIdSync();
  if (!userId) return;
  await fetchStudentAssignmentsList(supabase, userId, { force: false });
}
