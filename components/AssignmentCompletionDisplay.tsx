"use client";

import {
  canOfferManualCompleteAction,
  isAssignmentEffectivelyComplete,
  isManualCompletionActive,
  type AssignmentCompletionFields,
} from "@/lib/assignmentCompletion";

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
        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400">
          완료
        </span>
      ) : (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
          미완료
        </span>
      )}
      {manual ? (
        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800 dark:bg-violet-900/40 dark:text-violet-300">
          수동 완료
        </span>
      ) : null}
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
          className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-200 dark:hover:bg-indigo-900/50"
        >
          완료 처리
        </button>
      ) : null}
      {showCancel ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => onMark(row.id, false)}
          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-slate-200 dark:hover:bg-zinc-700"
        >
          완료 취소
        </button>
      ) : null}
    </div>
  );
}

export function progressPercentClass(
  row: AssignmentCompletionFields & { progress_percent?: number },
  base = "text-slate-600 dark:text-slate-400",
  done = "font-medium text-green-600 dark:text-green-400"
): string {
  return isAssignmentEffectivelyComplete(row) ? done : base;
}