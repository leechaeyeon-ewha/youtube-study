import type { SupabaseClient } from "@supabase/supabase-js";

export type BulkAssignToStudentResult = {
  inserted: number;
  skipped: number;
  assignmentIds: string[];
  error: string | null;
};

/**
 * 강사 권한 확인 후 — 담당 학생에게 여러 영상을 한 번에 배정 (이미 배정·삭제된 영상은 skipped)
 */
export async function bulkAssignVideosToStudent(
  supabase: SupabaseClient,
  studentId: string,
  videoIds: string[]
): Promise<BulkAssignToStudentResult> {
  const uniqueIds = [...new Set(videoIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { inserted: 0, skipped: 0, assignmentIds: [], error: null };
  }

  const { data: videoRows, error: videosError } = await supabase
    .from("videos")
    .select("id, prevent_skip_default, deleted_at")
    .in("id", uniqueIds);

  if (videosError) {
    return { inserted: 0, skipped: 0, assignmentIds: [], error: videosError.message };
  }

  const activeVideos = (videoRows ?? []).filter(
    (row) => !(row as { deleted_at?: string | null }).deleted_at
  ) as { id: string; prevent_skip_default?: boolean | null }[];

  const activeIdSet = new Set(activeVideos.map((v) => v.id));

  const { data: existingRows, error: existingError } = await supabase
    .from("assignments")
    .select("video_id")
    .eq("user_id", studentId)
    .in("video_id", [...activeIdSet]);

  if (existingError) {
    return { inserted: 0, skipped: 0, assignmentIds: [], error: existingError.message };
  }

  const alreadyAssigned = new Set(
    (existingRows ?? []).map((r) => (r as { video_id: string }).video_id)
  );

  const rowsToInsert = activeVideos
    .filter((v) => !alreadyAssigned.has(v.id))
    .map((v) => ({
      user_id: studentId,
      video_id: v.id,
      is_completed: false,
      progress_percent: 0,
      last_position: 0,
      is_visible: true,
      is_weekly_assignment: false,
      prevent_skip:
        typeof v.prevent_skip_default === "boolean" ? v.prevent_skip_default : true,
    }));

  if (rowsToInsert.length === 0) {
    return {
      inserted: 0,
      skipped: uniqueIds.length,
      assignmentIds: [],
      error: null,
    };
  }

  const { data: insertedRows, error: insertError } = await supabase
    .from("assignments")
    .insert(rowsToInsert)
    .select("id");

  if (insertError) {
    return { inserted: 0, skipped: 0, assignmentIds: [], error: insertError.message };
  }

  const assignmentIds = (insertedRows ?? [])
    .map((r) => (r as { id?: string }).id)
    .filter((id): id is string => typeof id === "string");

  return {
    inserted: assignmentIds.length,
    skipped: uniqueIds.length - assignmentIds.length,
    assignmentIds,
    error: null,
  };
}