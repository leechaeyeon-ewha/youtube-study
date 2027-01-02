/** 강사·관리자 영상 목록 — 강좌 내 기본 순서 (sort_order ↑, created_at ↑) */
export function sortVideosInCourseDefaultOrder<
  T extends { sort_order?: number | null; created_at?: string | null },
>(videos: readonly T[]): T[] {
  return [...videos].sort(
    (a, b) =>
      (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? "")
  );
}