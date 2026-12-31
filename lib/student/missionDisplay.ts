import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

export function videoDurationSec(video: StudentAssignmentRow["videos"]): number | null {
  const raw = video?.duration_sec;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

export function missionPlaybackTimes(mission: StudentAssignmentRow): {
  showClock: boolean;
  positionSec: number;
  durationSec: number;
} {
  const durationSec = videoDurationSec(mission.videos);
  const rawPos = mission.last_position ?? 0;
  const positionSec =
    typeof rawPos === "number" && Number.isFinite(rawPos) ? Math.max(0, Math.floor(rawPos)) : 0;

  if (durationSec == null) {
    return { showClock: false, positionSec, durationSec: 0 };
  }

  return {
    showClock: true,
    positionSec: Math.min(positionSec, durationSec),
    durationSec,
  };
}

export function missionChipLabel(mission: StudentAssignmentRow): string {
  if (mission.is_priority) return "오늘의 미션 · 우선 학습";
  if (mission.is_weekly_assignment) return "오늘의 미션 · 이번 주 과제";
  return "오늘의 미션";
}