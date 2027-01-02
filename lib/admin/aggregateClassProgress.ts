import type { SupabaseClient } from "@supabase/supabase-js";
import { countAssignmentsWithActiveVideo } from "@/lib/assignmentsActive";

const PAGE_SIZE = 1000;
const LOG_PREFIX = "[class-progress-summary]";

export type ClassProgressAggregateResult = {
  classProgress: Record<string, number>;
  classAssignmentCounts: Record<string, number>;
};

/** 삭제되지 않은 영상 배정만, 반 소속 학생(user_id → class_id) 기준 집계 */
export async function aggregateClassProgressWithSupabase(
  supabase: SupabaseClient
): Promise<ClassProgressAggregateResult> {
  const userToClass = await loadUserToClassMap(supabase);

  const { count, error: countError } = await countAssignmentsWithActiveVideo(supabase);
  if (countError) {
    console.error(LOG_PREFIX, "assignment count failed:", countError);
    throw new Error(countError);
  }

  const totals = new Map<string, { sum: number; count: number }>();

  if ((count ?? 0) === 0) {
    return { classProgress: {}, classAssignmentCounts: {} };
  }

  const totalRows = count ?? 0;
  let offset = 0;
  while (offset < totalRows) {
    const { data, error } = await supabase
      .from("assignments")
      .select("user_id, progress_percent, videos!inner(id)")
      .is("videos.deleted_at", null)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error(LOG_PREFIX, "assignments page failed:", error.message, { offset });
      throw new Error(error.message);
    }

    const list = (data ?? []) as { user_id: string; progress_percent: number | null }[];
    for (const row of list) {
      const classId = userToClass.get(row.user_id);
      if (!classId) continue;
      const pct = Number(row.progress_percent ?? 0);
      const entry = totals.get(classId) ?? { sum: 0, count: 0 };
      entry.sum += pct;
      entry.count += 1;
      totals.set(classId, entry);
    }

    if (list.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  const classProgress: Record<string, number> = {};
  const classAssignmentCounts: Record<string, number> = {};
  totals.forEach(({ sum, count: n }, classId) => {
    classAssignmentCounts[classId] = n;
    classProgress[classId] = n === 0 ? 0 : Math.round((sum / n) * 10) / 10;
  });

  return { classProgress, classAssignmentCounts };
}

async function loadUserToClassMap(supabase: SupabaseClient): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, class_id")
      .eq("role", "student")
      .not("class_id", "is", null)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error(LOG_PREFIX, "profiles page failed:", error.message, { offset });
      throw new Error(error.message);
    }

    const list = data ?? [];
    for (const row of list) {
      const id = row.id as string;
      const classId = row.class_id as string | null;
      if (id && classId) map.set(id, classId);
    }

    if (list.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return map;
}