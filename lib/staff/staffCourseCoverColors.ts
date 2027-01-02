import {
  buildPlaylistCoverColorMap,
  getPlaylistCoverColorClass,
  type CoverColorClass,
} from "@/lib/student/studentCover";
import { earliestCreatedAt } from "@/lib/listSort";

export type StaffCoverColorGroup = {
  courseId: string | null;
  videos: { created_at?: string | null }[];
};

/** 관리자·강사 공통: 강좌별 대표 시각(영상 최초 created_at)으로 학생과 같은 맵 알고리즘 적용 */
export function buildStaffCourseCoverColorMap(
  groups: StaffCoverColorGroup[]
): ReadonlyMap<string, CoverColorClass> {
  const inputs = groups
    .filter((g): g is StaffCoverColorGroup & { courseId: string } => Boolean(g.courseId))
    .map((g) => ({
      id: g.courseId,
      earliestAssignedAt: earliestCreatedAt(g.videos.map((v) => v.created_at)),
    }));
  return buildPlaylistCoverColorMap(inputs);
}

export function staffCourseCoverClass(
  map: ReadonlyMap<string, CoverColorClass>,
  courseId: string | null | undefined
): CoverColorClass {
  if (!courseId) return "c1";
  return getPlaylistCoverColorClass(map, courseId);
}

export function formatCourseVideoCount(count: number): string {
  return `${Math.max(0, count)}강`;
}