import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllClasses } from "@/lib/supabasePaginatedFetch";
import { fetchAdminStudentsForAssign, fetchTeacherStudents } from "@/lib/studentsListFetch";

export type ProgressExportStudent = {
  id: string;
  full_name: string | null;
  email: string | null;
  grade: string | null;
  class_id: string | null;
  enrollment_status: "enrolled" | "withdrawn";
};

export type ProgressExportRequestBody = {
  classIds?: string[];
  studentIds?: string[];
  selectAll?: boolean;
  includeWithdrawn?: boolean;
};

function normalizeStudent(row: Record<string, unknown>): ProgressExportStudent {
  const status = row.enrollment_status as string | undefined;
  return {
    id: String(row.id),
    full_name: (row.full_name as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    grade: (row.grade as string | null) ?? null,
    class_id: (row.class_id as string | null) ?? null,
    enrollment_status: status === "withdrawn" ? "withdrawn" : "enrolled",
  };
}

function displayName(s: ProgressExportStudent): string {
  return (s.full_name ?? s.email ?? s.id).trim();
}

export function filterStudentsByEnrollment(
  students: ProgressExportStudent[],
  includeWithdrawn: boolean
): ProgressExportStudent[] {
  if (includeWithdrawn) return students;
  return students.filter((s) => s.enrollment_status === "enrolled");
}

export async function loadProgressExportRoster(
  supabase: SupabaseClient,
  role: "admin" | "teacher",
  teacherId?: string
): Promise<{ students: ProgressExportStudent[]; error: string | null }> {
  if (role === "teacher") {
    if (!teacherId) {
      return { students: [], error: "강사 정보가 없습니다." };
    }
    const { data, error } = await fetchTeacherStudents(supabase, teacherId);
    if (error) return { students: [], error };
    return { students: data.map((row) => normalizeStudent(row)), error: null };
  }

  const { data, error } = await fetchAdminStudentsForAssign(supabase);
  if (error) return { students: [], error };
  const hasEnrollment = data.some((row) => "enrollment_status" in row);
  return {
    students: data.map((row) =>
      normalizeStudent({
        ...row,
        enrollment_status: hasEnrollment
          ? ((row as { enrollment_status?: string }).enrollment_status ?? "enrolled")
          : "enrolled",
      })
    ),
    error: null,
  };
}

export type ProgressExportTargetMeta =
  | { kind: "all" }
  | { kind: "classes"; classTitles: string[] }
  | { kind: "students"; studentLabels: string[] };

export type ResolveExportStudentsResult =
  | { ok: true; students: ProgressExportStudent[]; target: ProgressExportTargetMeta }
  | { ok: false; message: string; status: number };

async function classTitlesForIds(
  supabase: SupabaseClient,
  classIds: string[]
): Promise<string[]> {
  const { data, error } = await fetchAllClasses(supabase, "id, title");
  if (error) return [];
  const byId = new Map<string, string>();
  for (const row of data as { id: string; title: string }[]) {
    byId.set(row.id, row.title?.trim() || "반");
  }
  const titles = classIds.map((id) => {
    const t = byId.get(id)?.trim();
    return t && t.length > 0 ? t : "반";
  });
  return [...titles].sort((a, b) => a.localeCompare(b, "ko"));
}

/**
 * 요청 본문 → 엑셀에 넣을 학생 목록 (이름순).
 * 강사: roster 밖 studentId → 403.
 * 퇴원생은 includeWithdrawn 없으면 선택·반 포함 불가.
 */
export async function resolveProgressExportStudents(
  supabase: SupabaseClient,
  body: ProgressExportRequestBody,
  role: "admin" | "teacher",
  teacherId?: string
): Promise<ResolveExportStudentsResult> {
  const includeWithdrawn = body.includeWithdrawn === true;
  const classIds = Array.isArray(body.classIds)
    ? body.classIds.filter((id) => typeof id === "string" && id.trim())
    : [];
  const studentIds = Array.isArray(body.studentIds)
    ? body.studentIds.filter((id) => typeof id === "string" && id.trim())
    : [];
  const selectAll = body.selectAll === true;

  if (!selectAll && classIds.length === 0 && studentIds.length === 0) {
    return { ok: false, message: "반, 학생, 또는 전체 선택 중 하나를 지정해 주세요.", status: 400 };
  }

  const { students: roster, error } = await loadProgressExportRoster(supabase, role, teacherId);
  if (error) {
    return { ok: false, message: error, status: 500 };
  }

  const rosterById = new Map(roster.map((s) => [s.id, s]));
  const eligible = filterStudentsByEnrollment(roster, includeWithdrawn);
  const eligibleSet = new Set(eligible.map((s) => s.id));

  if (role === "teacher" && studentIds.length > 0) {
    for (const id of studentIds) {
      if (!rosterById.has(id)) {
        return { ok: false, message: "담당 학생이 아닌 ID가 포함되어 있습니다.", status: 403 };
      }
    }
  }

  if (role === "admin" && studentIds.length > 0) {
    for (const id of studentIds) {
      if (!rosterById.has(id)) {
        return { ok: false, message: "존재하지 않는 학생 ID가 포함되어 있습니다.", status: 400 };
      }
    }
  }

  const assertEligible = (id: string): ResolveExportStudentsResult | null => {
    if (!eligibleSet.has(id)) {
      const row = rosterById.get(id);
      if (row?.enrollment_status === "withdrawn") {
        return {
          ok: false,
          message: "퇴원생은 «퇴원생 포함»을 켠 뒤 선택해 주세요.",
          status: 400,
        };
      }
      return { ok: false, message: "선택할 수 없는 학생이 포함되어 있습니다.", status: 400 };
    }
    return null;
  };

  let picked: ProgressExportStudent[] = [];

  if (selectAll) {
    picked = [...eligible];
  } else if (classIds.length > 0) {
    const classSet = new Set(classIds);
    picked = eligible.filter((s) => s.class_id != null && classSet.has(s.class_id));
  }

  if (studentIds.length > 0) {
    const byId: ProgressExportStudent[] = [];
    for (const id of studentIds) {
      const bad = assertEligible(id);
      if (bad) return bad;
      const row = rosterById.get(id);
      if (row && eligibleSet.has(id)) {
        byId.push(row);
      }
    }
    if (classIds.length > 0 || selectAll) {
      const merge = new Map(picked.map((s) => [s.id, s]));
      for (const s of byId) merge.set(s.id, s);
      picked = [...merge.values()];
    } else {
      picked = byId;
    }
  }

  if (picked.length === 0) {
    return { ok: false, message: "다운로드할 학생이 없습니다.", status: 400 };
  }

  picked.sort((a, b) => displayName(a).localeCompare(displayName(b), "ko"));

  let target: ProgressExportTargetMeta;
  if (selectAll) {
    target = { kind: "all" };
  } else if (classIds.length > 0 && studentIds.length === 0) {
    const classTitles = await classTitlesForIds(supabase, classIds);
    target = { kind: "classes", classTitles };
  } else {
    target = {
      kind: "students",
      studentLabels: picked.map((s) => displayName(s)),
    };
  }

  return { ok: true, students: picked, target };
}