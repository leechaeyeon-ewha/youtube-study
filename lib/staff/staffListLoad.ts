/** staff 홈·반·배정·영상 목록 load() 공통 옵션 */
export type StaffListLoadOptions = {
  /** 저장 후·현재 화면 즉시 갱신 — 30초·캐시 신선도 무시 */
  force?: boolean;
  /** 전체 스피너 없이 백그라운드 재조회 (기존 목록 유지) */
  background?: boolean;
};

export function staffListNeedsNetwork(
  opts: StaffListLoadOptions | undefined,
  peeked: unknown,
  isFresh: () => boolean
): boolean {
  if (opts?.force === true) return true;
  if (!peeked) return true;
  return !isFresh();
}