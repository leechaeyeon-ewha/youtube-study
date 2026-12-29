import type { SupabaseClient } from "@supabase/supabase-js";

export const ASSIGNMENT_SELECT_ADMIN_ACTIVE =
  "id, user_id, is_completed, manual_completed_at, manual_completed_by, progress_percent, last_position, last_watched_at, started_at, prevent_skip, is_visible, is_priority, created_at, videos!inner(id, title, video_id, course_id, deleted_at, courses(id, title))";

export function getAssignmentVideoDeletedAt(row: { videos?: unknown }): string | null | undefined {
  const v = row.videos;
  const one = Array.isArray(v) ? v[0] : v;
  if (!one || typeof one !== "object") return undefined;
  return (one as { deleted_at?: string | null }).deleted_at ?? null;
}

export function isAssignmentWithActiveVideo(row: { videos?: unknown }): boolean {
  const v = row.videos;
  if (v == null) return false;
  return getAssignmentVideoDeletedAt(row) == null;
}

export function filterAssignmentsWithActiveVideo<T extends { videos?: unknown }>(rows: T[]): T[] {
  return rows.filter(isAssignmentWithActiveVideo);
}

export async function countAssignmentsWithActiveVideo(
  supabase: SupabaseClient
): Promise<{ count: number; error: string | null }> {
  const { count, error } = await supabase
    .from("assignments")
    .select("id, videos!inner(id)", { count: "exact", head: true })
    .is("videos.deleted_at", null);

  if (error) return { count: 0, error: error.message };
  return { count: count ?? 0, error: null };
}