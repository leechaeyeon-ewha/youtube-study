/** 배정 완료 판정 (자동 is_completed + 수동 manual_completed_at) */

export interface AssignmentCompletionFields {
  is_completed: boolean;
  manual_completed_at?: string | null;
}

export function isAssignmentEffectivelyComplete(a: AssignmentCompletionFields): boolean {
  return a.is_completed === true || a.manual_completed_at != null;
}

export function isManualCompletionActive(a: AssignmentCompletionFields): boolean {
  return a.manual_completed_at != null;
}

/** 관리자·강사: 자동 완료만 된 경우 완료 처리 버튼 숨김 */
export function canOfferManualCompleteAction(a: AssignmentCompletionFields): boolean {
  return a.manual_completed_at == null && a.is_completed !== true;
}