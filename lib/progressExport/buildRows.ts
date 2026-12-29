import {
  assignmentVideoTitle,
  type ProgressExportAssignment,
} from "@/lib/progressExport/fetchAssignments";
import {
  progressExportCompletionLabel,
  progressExportWatchPercent,
} from "@/lib/progressExport/completionLabel";
import type { ProgressExportStudent } from "@/lib/progressExport/resolveStudents";

export type ProgressExportSheetRow = {
  grade: string;
  name: string;
  videoTitle: string;
  watchPercent: number;
  completion: string;
};

function studentName(s: ProgressExportStudent): string {
  return s.full_name ?? s.email ?? s.id;
}

export function buildProgressExportSheetRows(
  students: ProgressExportStudent[],
  assignments: ProgressExportAssignment[]
): ProgressExportSheetRow[] {
  const byUser = new Map<string, ProgressExportAssignment[]>();
  for (const a of assignments) {
    const list = byUser.get(a.user_id) ?? [];
    list.push(a);
    byUser.set(a.user_id, list);
  }

  const rows: ProgressExportSheetRow[] = [];

  for (const student of students) {
    const list = byUser.get(student.id) ?? [];
    if (list.length === 0) {
      rows.push({
        grade: student.grade ?? "",
        name: studentName(student),
        videoTitle: "배정 없음",
        watchPercent: 0,
        completion: "미완료",
      });
      continue;
    }

    const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
    for (const a of sorted) {
      rows.push({
        grade: student.grade ?? "",
        name: studentName(student),
        videoTitle: assignmentVideoTitle(a),
        watchPercent: progressExportWatchPercent(a.progress_percent),
        completion: progressExportCompletionLabel(a),
      });
    }
  }

  return rows;
}