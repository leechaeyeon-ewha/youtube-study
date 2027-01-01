import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

export function videoDurationSec(video: StudentAssignmentRow["videos"]): number | null {
  const raw = video?.duration_sec;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

export function missionResumePositionSec(mission: StudentAssignmentRow): number {
  const rawPos = mission.last_position ?? 0;
  if (typeof rawPos !== "number" || !Number.isFinite(rawPos)) return 0;
  const sec = Math.max(0, Math.floor(rawPos));
  const durationSec = videoDurationSec(mission.videos);
  if (durationSec != null) return Math.min(sec, durationSec);
  return sec;
}

export function missionChipLabel(mission: StudentAssignmentRow): string {
  if (mission.is_priority) return "오늘의 미션 · 우선 학습";
  if (mission.is_weekly_assignment) return "오늘의 미션 · 이번 주 과제";
  return "오늘의 미션";
}