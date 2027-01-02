import type { SupabaseClient } from "@supabase/supabase-js";
import { isStudentVisibleToParent } from "@/lib/parent/studentVisibility";
import { isUuidString } from "@/lib/parent/uuid";

export type ParentChildDto = {
  id: string;
  name: string | null;
  grade: string | null;
  class_title: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  grade: string | null;
  role: string;
  enrollment_status?: string | null;
  withdrawn_at?: string | null;
  class_id?: string | null;
  classes?: { title: string | null } | { title: string | null }[] | null;
};

function classTitleFromRow(row: ProfileRow): string | null {
  const c = row.classes;
  if (!c) return null;
  const one = Array.isArray(c) ? c[0] : c;
  const t = one?.title;
  return typeof t === "string" && t.trim() ? t.trim() : null;
}

function toDto(row: ProfileRow): ParentChildDto {
  return {
    id: row.id,
    name: row.full_name ?? null,
    grade: row.grade ?? null,
    class_title: classTitleFromRow(row),
  };
}

const STUDENT_SELECT =
  "id, full_name, grade, role, enrollment_status, withdrawn_at, class_id, classes(title)";

export async function listActiveParentChildren(
  service: SupabaseClient,
  parentId: string
): Promise<{ data: ParentChildDto[]; error: string | null }> {
  const { data: links, error: linkErr } = await service
    .from("parent_students")
    .select("student_id")
    .eq("parent_id", parentId)
    .is("ended_at", null);

  if (linkErr) return { data: [], error: linkErr.message };
  const ids = (links ?? []).map((l) => l.student_id as string).filter(Boolean);
  if (ids.length === 0) return { data: [], error: null };

  const { data: profiles, error: profErr } = await service
    .from("profiles")
    .select(STUDENT_SELECT)
    .in("id", ids);

  if (profErr) return { data: [], error: profErr.message };

  const visible = (profiles ?? [] as ProfileRow[])
    .filter((p) => isStudentVisibleToParent(p))
    .map(toDto);
  visible.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ko"));
  return { data: visible, error: null };
}

export async function getParentChildIfLinked(
  service: SupabaseClient,
  parentId: string,
  studentId: string
): Promise<{ data: ParentChildDto | null; error: string | null; notFound: boolean }> {
  if (!isUuidString(studentId)) {
    return { data: null, error: null, notFound: true };
  }

  const { data: link, error: linkErr } = await service
    .from("parent_students")
    .select("id")
    .eq("parent_id", parentId)
    .eq("student_id", studentId)
    .is("ended_at", null)
    .maybeSingle();

  if (linkErr) return { data: null, error: linkErr.message, notFound: false };
  if (!link) return { data: null, error: null, notFound: true };

  const { data: profile, error: profErr } = await service
    .from("profiles")
    .select(STUDENT_SELECT)
    .eq("id", studentId)
    .maybeSingle();

  if (profErr) return { data: null, error: profErr.message, notFound: false };
  if (!profile || !isStudentVisibleToParent(profile as ProfileRow)) {
    return { data: null, error: null, notFound: true };
  }

  return { data: toDto(profile as ProfileRow), error: null, notFound: false };
}