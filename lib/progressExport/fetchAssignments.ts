import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSIGNMENTS_LIST_PAGE_SIZE } from "@/lib/adminAssignmentsList";

const EXPORT_SELECT =
  "id, user_id, is_completed, manual_completed_at, progress_percent, videos!inner(id, title, deleted_at)";

/** PostgREST .in() URL 길이 대비 — user_id 묶음 크기 */
export const PROGRESS_EXPORT_IN_CHUNK_SIZE = 80;

export type ProgressExportAssignment = {
  id: string;
  user_id: string;
  is_completed: boolean | null;
  manual_completed_at: string | null;
  progress_percent: number | null;
  videos: { title: string } | { title: string }[] | null;
};

function chunkIds(ids: string[], size: number): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    out.push(ids.slice(i, i + size));
  }
  return out;
}

async function fetchAssignmentsForUserChunk(
  supabase: SupabaseClient,
  userIdChunk: string[]
): Promise<{ data: ProgressExportAssignment[]; error: string | null }> {
  const all: ProgressExportAssignment[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from("assignments")
      .select(EXPORT_SELECT)
      .in("user_id", userIdChunk)
      .is("videos.deleted_at", null)
      .order("id", { ascending: true })
      .range(offset, offset + ASSIGNMENTS_LIST_PAGE_SIZE - 1);

    if (error) {
      return { data: [], error: error.message };
    }

    const list = (data ?? []) as ProgressExportAssignment[];
    all.push(...list);
    if (list.length < ASSIGNMENTS_LIST_PAGE_SIZE) {
      break;
    }
    offset += ASSIGNMENTS_LIST_PAGE_SIZE;
  }

  return { data: all, error: null };
}

/** 선택 학생들의 배정 전량 — 조회 하나라도 실패 시 error (부분 결과 없음) */
export async function fetchAllAssignmentsForProgressExport(
  supabase: SupabaseClient,
  userIds: string[]
): Promise<{ data: ProgressExportAssignment[]; error: string | null }> {
  if (userIds.length === 0) {
    return { data: [], error: null };
  }

  const unique = [...new Set(userIds)];
  const chunks = chunkIds(unique, PROGRESS_EXPORT_IN_CHUNK_SIZE);
  const all: ProgressExportAssignment[] = [];

  for (const chunk of chunks) {
    const { data, error } = await fetchAssignmentsForUserChunk(supabase, chunk);
    if (error) {
      return { data: [], error };
    }
    all.push(...data);
  }

  return { data: all, error: null };
}

export function assignmentVideoTitle(row: ProgressExportAssignment): string {
  const v = row.videos;
  const one = Array.isArray(v) ? v[0] : v;
  return one?.title?.trim() || "(제목 없음)";
}