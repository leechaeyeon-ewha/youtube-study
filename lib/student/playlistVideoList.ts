import { sortArray, type ListSortOption } from "@/lib/listSort";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

/** `/student/playlist/[id]` 영상 목록 초기 정렬과 동일 */
export const STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT: ListSortOption = "date-desc";

export function sortStudentPlaylistVideosForList(
  items: readonly StudentAssignmentRow[],
  option: ListSortOption = STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT
): StudentAssignmentRow[] {
  return sortArray(items, option, (a) => a.videos?.title ?? "", (a) => a.created_at);
}