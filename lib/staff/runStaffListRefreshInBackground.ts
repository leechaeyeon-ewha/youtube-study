/**
 * 저장 성공 후 목록 SWR 갱신 — 버튼/로딩 UI와 분리 (await 금지)
 */
export function runStaffListRefreshInBackground(refresh: () => void | Promise<void>): void {
  void Promise.resolve().then(refresh);
}