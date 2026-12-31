import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

function isIncomplete(a: StudentAssignmentRow): boolean {
  return !isAssignmentEffectivelyComplete(a);
}

function byCreatedAtAsc(a: StudentAssignmentRow, b: StudentAssignmentRow): number {
  return (a.created_at ?? "").localeCompare(b.created_at ?? "");
}

/** 설명서 5장: 우선 학습 미완료 첫 강 → 주간 과제 보던 중 → 주간 첫 미완료 */
export function pickTodayMission(assignments: StudentAssignmentRow[]): StudentAssignmentRow | null {
  const priority = assignments.filter((a) => a.is_priority && isIncomplete(a)).sort(byCreatedAtAsc);
  if (priority.length > 0) return priority[0]!;

  const weekly = assignments.filter((a) => a.is_weekly_assignment && isIncomplete(a));
  const inProgress = weekly
    .filter((a) => (a.progress_percent ?? 0) > 0)
    .sort((a, b) => (b.last_watched_at ?? "").localeCompare(a.last_watched_at ?? ""));
  if (inProgress.length > 0) return inProgress[0]!;

  const weeklySorted = [...weekly].sort(byCreatedAtAsc);
  if (weeklySorted.length > 0) return weeklySorted[0]!;

  return null;
}

/** 홈 오늘의 미션에 표시하는 진도 % (반올림 정수) */
export function missionProgressDisplayPercent(a: StudentAssignmentRow): number {
  const raw = a.progress_percent ?? 0;
  const pct = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

export function missionCtaLabel(a: StudentAssignmentRow): "이어보기" | "시작하기" {
  return missionProgressDisplayPercent(a) === 0 ? "시작하기" : "이어보기";
}