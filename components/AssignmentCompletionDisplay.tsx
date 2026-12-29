"use client";

import {
  canOfferManualCompleteAction,
  isAssignmentEffectivelyComplete,
  isManualCompletionActive,
  type AssignmentCompletionFields,
} from "@/lib/assignmentCompletion";
import { posterBtn } from "@/components/ui/posterClass";

export function AssignmentCompletionBadge({
  row,
  staff = false,
}: {
  row: AssignmentCompletionFields;
  staff?: boolean;
}) {
  const done = isAssignmentEffectivelyComplete(row);
  const manual = staff && isManualCompletionActive(row);

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {done ? (
        <span className="chip ok dot">완료</span>
      ) : (
        <span className="chip warn dot">미완료</span>
      )}
      {manual ? <span className="chip brand">수동 완료</span> : null}
    </span>
  );
}

export function AssignmentManualCompleteActions({
  row,
  loading,
  onMark,
}: {
  row: AssignmentCompletionFields & { id: string };
  loading?: boolean;
  onMark: (assignmentId: string, marked: boolean) => void;
}) {
  const showMark = canOfferManualCompleteAction(row);
  const showCancel = isManualCompletionActive(row);

  if (!showMark && !showCancel) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {showMark ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => onMark(row.id, true)}
          className={posterBtn("primary", { sm: true })}
        >
          완료 처리
        </button>
      ) : null}
      {showCancel ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => onMark(row.id, false)}
          className={posterBtn("ghost", { sm: true })}
        >
          완료 취소
        </button>
      ) : null}
    </div>
  );
}

export function progressPercentClass(
  row: AssignmentCompletionFields & { progress_percent?: number },
  base = "text-muted",
  done = "font-medium text-[var(--ok-text)]"
): string {
  return isAssignmentEffectivelyComplete(row) ? done : base;
}