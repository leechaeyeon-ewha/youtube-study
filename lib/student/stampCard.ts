import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

export type StampSlotState = "done" | "doing" | "todo";

export interface StampTask {
  assignmentId: string;
  label: string;
  state: StampSlotState;
  /** 0–100, doing 칸 채움 */
  percent: number;
  tiltKey: string;
}

const STATE_ORDER: Record<StampSlotState, number> = { done: 0, doing: 1, todo: 2 };

export function stampSlotState(a: StudentAssignmentRow): StampSlotState {
  if (isAssignmentEffectivelyComplete(a)) return "done";
  if ((a.progress_percent ?? 0) > 0) return "doing";
  return "todo";
}

/** attendance-example.html tilt() — 같은 강의는 항상 같은 각도 */
export function stampTiltDeg(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) % 100003;
  }
  return (h % 25) - 12;
}

export function buildWeeklyStampTasks(weeklyAssignments: StudentAssignmentRow[]): StampTask[] {
  const tasks: StampTask[] = weeklyAssignments
    .filter((a) => a.videos?.title)
    .map((a) => {
      const state = stampSlotState(a);
      const raw = a.progress_percent ?? 0;
      const percent =
        state === "done" ? 100 : Math.min(100, Math.max(0, Math.floor(raw)));
      const title = a.videos!.title;
      const label = title.length > 14 ? `${title.slice(0, 13)}…` : title;
      return {
        assignmentId: a.id,
        label,
        state,
        percent,
        tiltKey: a.id,
      };
    });

  return [...tasks].sort((x, y) => STATE_ORDER[x.state] - STATE_ORDER[y.state]);
}