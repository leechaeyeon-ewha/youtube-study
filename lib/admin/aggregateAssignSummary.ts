import type { SupabaseClient } from "@supabase/supabase-js";
import { countAssignmentsWithActiveVideo } from "@/lib/assignmentsActive";

const PAGE_SIZE = 1000;
const LOG_PREFIX = "[assign-summary]";

export interface AssignSummaryEntry {
  total: number;
  completed: number;
  priority: number;
}

type AssignmentSummaryRow = {
  user_id: string;
  is_completed: boolean | null;
  manual_completed_at: string | null;
  is_priority: boolean | null;
};

/** 활성(deleted_at null) 영상 배정 전량 — id 오름차순 페이지(순차) */
export async function aggregateAssignSummaryWithSupabase(
  supabase: SupabaseClient
): Promise<Record<string, AssignSummaryEntry>> {
  const { count, error: countError } = await countAssignmentsWithActiveVideo(supabase);
  if (countError) {
    console.error(LOG_PREFIX, "assignment count failed:", countError);
    throw new Error(countError);
  }

  const totals = new Map<string, AssignSummaryEntry>();
  const totalRows = count ?? 0;
  if (totalRows === 0) {
    return {};
  }

  let offset = 0;
  while (offset < totalRows) {
    const { data, error } = await supabase
      .from("assignments")
      .select("user_id, is_completed, manual_completed_at, is_priority, videos!inner(id)")
      .is("videos.deleted_at", null)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error(LOG_PREFIX, "assignments page failed:", error.message, { offset });
      throw new Error(error.message);
    }

    const list = (data ?? []) as AssignmentSummaryRow[];
    for (const row of list) {
      const uid = row.user_id;
      const entry = totals.get(uid) ?? { total: 0, completed: 0, priority: 0 };
      entry.total += 1;
      if (row.is_completed || row.manual_completed_at) entry.completed += 1;
      if (row.is_priority) entry.priority += 1;
      totals.set(uid, entry);
    }

    if (list.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return Object.fromEntries(totals);
}