import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";
import {
  sortStudentPlaylistVideosForList,
  STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT,
} from "@/lib/student/playlistVideoList";

/** 강의 목록·재생목록 페이지와 동일한 정렬 */
export function sortWatchLectureRows(rows: readonly StudentAssignmentRow[]): StudentAssignmentRow[] {
  return sortStudentPlaylistVideosForList(rows, STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT);
}

/** 현재 강과 같은 재생목록(또는 개별 영상 묶음)에 속한 배정만 */
export function filterAssignmentsInSameListScope(
  allVisible: readonly StudentAssignmentRow[],
  anchor: StudentAssignmentRow
): StudentAssignmentRow[] {
  const courseId = anchor.videos?.course_id ?? null;
  return allVisible.filter((a) => {
    if (!a.videos) return false;
    const cid = a.videos.course_id ?? null;
    if (courseId === null) return cid === null;
    return cid === courseId;
  });
}

export function getNextAssignmentInWatchSequence(
  currentAssignmentId: string,
  sortedScope: readonly StudentAssignmentRow[]
): StudentAssignmentRow | null {
  const idx = sortedScope.findIndex((a) => a.id === currentAssignmentId);
  if (idx < 0 || idx >= sortedScope.length - 1) return null;
  return sortedScope[idx + 1] ?? null;
}

export function formatWatchSequencePositionLabel(index: number, total: number): string | null {
  if (total <= 0 || index < 0) return null;
  return `${total}강 중 ${index + 1}번째`;
}

export function formatWatchProgressLabel(progressPercent: number): string {
  return `${Math.round(progressPercent)}% 봤어요`;
}