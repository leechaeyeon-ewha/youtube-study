import { earliestCreatedAt, latestCreatedAt } from "@/lib/listSort";
import { courseSubjectLabel } from "@/lib/student/studentCover";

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
    courses?: { id: string; title: string; subject?: string | null } | null;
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
  /** DB courses.subject 가 있을 때만 */
  subject?: string | null;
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
      subject?: string;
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
    const subject = courseSubjectLabel(v.courses ?? null);
    if (!byCourse.has(key)) {
      byCourse.set(key, {
        title,
        count: 0,
        completed: 0,
        assignedDates: [],
        hasPriority: false,
        subject: subject ?? undefined,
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
      subject: value.subject ?? null,
    });
  });
  return cards;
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