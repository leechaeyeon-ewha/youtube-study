/** 엑셀 «완료 여부» 열: 자동 완료 / 수동 완료 / 미완료 */

export function progressExportCompletionLabel(row: {
  is_completed: boolean | null;
  manual_completed_at?: string | null;
}): string {
  if (row.manual_completed_at != null) return "수동 완료";
  if (row.is_completed === true) return "자동 완료";
  return "미완료";
}

export function progressExportWatchPercent(progress: number | null | undefined): number {
  if (progress == null || Number.isNaN(Number(progress))) return 0;
  return Math.round(Number(progress));
}