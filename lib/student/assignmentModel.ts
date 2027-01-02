import { earliestCreatedAt, latestCreatedAt } from "@/lib/listSort";
import { sortStudentPlaylistVideosForList } from "@/lib/student/playlistVideoList";

export const STANDALONE_PLAYLIST_ID = "standalone";
export const STANDALONE_PLAYLIST_TITLE = "개별 보충 영상";

export interface StudentAssignmentRow {
  id: string;
  is_completed: boolean;
  manual_completed_at?: string | null;
  progress_percent: number;
  last_position?: number | null;
  last_watched_at?: string | null;
  is_visible?: boolean;
  is_weekly_assignment?: boolean;
  is_priority?: boolean;
  created_at?: string | null;
  videos: {
    id: string;
    title: string;
    video_id: string;
    course_id?: string | null;
    duration_sec?: number | null;
    courses?: { id: string; title: string } | null;
  } | null;
}

export interface PlaylistCard {
  id: string;
  title: string;
  videoCount: number;
  completedCount: number;
  earliestAssignedAt?: string;
  latestAssignedAt?: string;
  hasPriority: boolean;
}

export function buildPlaylistCards(
  assignments: StudentAssignmentRow[],
  isComplete: (a: StudentAssignmentRow) => boolean
): PlaylistCard[] {
  const byCourse = new Map<
    string,
    {
      title: string;
      count: number;
      completed: number;
      assignedDates: string[];
      hasPriority: boolean;
    }
  >();
  for (const a of assignments) {
    const v = a.videos;
    if (!v) continue;
    const courseId = v.course_id ?? null;
    const key = courseId ?? STANDALONE_PLAYLIST_ID;
    const title =
      key === STANDALONE_PLAYLIST_ID
        ? STANDALONE_PLAYLIST_TITLE
        : (v.courses && !Array.isArray(v.courses) ? v.courses.title : null) ?? "기타";
    if (!byCourse.has(key)) {
      byCourse.set(key, {
        title,
        count: 0,
        completed: 0,
        assignedDates: [],
        hasPriority: false,
      });
    }
    const entry = byCourse.get(key)!;
    entry.count += 1;
    if (isComplete(a)) entry.completed += 1;
    if (a.is_priority) entry.hasPriority = true;
    if (a.created_at) entry.assignedDates.push(a.created_at);
  }
  const cards: PlaylistCard[] = [];
  byCourse.forEach((value, id) => {
    cards.push({
      id,
      title: value.title,
      videoCount: value.count,
      completedCount: value.completed,
      earliestAssignedAt: earliestCreatedAt(value.assignedDates),
      latestAssignedAt: latestCreatedAt(value.assignedDates),
      hasPriority: value.hasPriority,
    });
  });
  return cards;
}

export function getPlaylistIdForAssignment(a: StudentAssignmentRow): string {
  const v = a.videos;
  if (!v) return STANDALONE_PLAYLIST_ID;
  return v.course_id ?? STANDALONE_PLAYLIST_ID;
}

/**
 * 재생목록 카드 하단 CTA용: 미완료 중 progress>0 이면 last_watched_at 최신,
 * 없으면 강의 목록 화면(기본 정렬)에서 위에서부터 첫 미완료 강의.
 */
export function pickPlaylistContinueAssignment(
  playlistId: string,
  assignments: StudentAssignmentRow[],
  isComplete: (a: StudentAssignmentRow) => boolean
): StudentAssignmentRow | null {
  const inPlaylist = assignments.filter((a) => {
    if (!a.videos) return false;
    return getPlaylistIdForAssignment(a) === playlistId;
  });
  const incomplete = inPlaylist.filter((a) => !isComplete(a));
  if (incomplete.length === 0) return null;

  const inProgress = incomplete
    .filter((a) => (a.progress_percent ?? 0) > 0)
    .sort((a, b) => (b.last_watched_at ?? "").localeCompare(a.last_watched_at ?? ""));
  if (inProgress.length > 0) return inProgress[0]!;

  const sortedForList = sortStudentPlaylistVideosForList(inPlaylist);
  for (const a of sortedForList) {
    if (!isComplete(a)) return a;
  }
  return null;
}

export function getPlaylistTitleForAssignment(a: StudentAssignmentRow): string {
  const v = a.videos;
  if (!v) return "기타";
  const courseId = v.course_id ?? null;
  if (courseId === null) return STANDALONE_PLAYLIST_TITLE;
  if (v.courses && !Array.isArray(v.courses)) return v.courses.title;
  return "기타";
}

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchesVideoTitleSearch(title: string, query: string): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  return normalizeSearchText(title).includes(normalizedQuery);
}