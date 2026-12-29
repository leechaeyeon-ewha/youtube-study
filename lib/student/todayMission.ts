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

export function missionCtaLabel(a: StudentAssignmentRow): "이어보기" | "시작하기" {
  const raw = a.progress_percent ?? 0;
  const pct = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  /* 저장 진도 0%·미시청은 '시작하기' (0.01% 같은 반올림만 이어보기) */
  if (pct < 0.01) return "시작하기";
  return "이어보기";
}