import { sortArray, type ListSortOption } from "@/lib/listSort";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";
import { compareStudentLectureTitles } from "@/lib/student/lectureTitleOrder";

/** `/student/playlist/[id]` 영상 목록 초기 정렬 · 다음 강 · 시청 목록 공통 기본값 */
export const STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT: ListSortOption = "lecture-asc";

export function sortStudentPlaylistVideosForList(
  items: readonly StudentAssignmentRow[],
  option: ListSortOption = STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT
): StudentAssignmentRow[] {
  if (option === "lecture-asc" || option === "lecture-desc") {
    const asc = option === "lecture-asc";
    return [...items].sort((a, b) =>
      compareStudentLectureTitles(a.videos?.title ?? "", b.videos?.title ?? "", asc)
    );
  }
  return sortArray(items, option, (a) => a.videos?.title ?? "", (a) => a.created_at);
}