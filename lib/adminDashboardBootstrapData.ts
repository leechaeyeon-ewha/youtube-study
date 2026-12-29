import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAdminStudentsFull } from "@/lib/studentsListFetch";

/** GET /api/admin/students (scope 없음) 과 동일한 JSON 배열 */
export async function loadAdminStudentsForDashboard(
  supabase: SupabaseClient
): Promise<{ data: Record<string, unknown>[]; error: string | null }> {
  const { data: fetched, error: fetchError } = await fetchAdminStudentsFull(supabase);
  if (fetchError) return { data: [], error: fetchError };

  const isMinimal = fetched.length > 0 && !("report_token" in fetched[0]);
  const isWithoutTeacher = !isMinimal && fetched.length > 0 && !("teacher_id" in fetched[0]);

  let data: Record<string, unknown>[];
  if (isMinimal) {
    data = fetched.map((row) => ({
      ...row,
      report_token: null,
      is_report_enabled: false,
      parent_phone: null,
      class_id: null,
      grade: null,
      enrollment_status: "enrolled",
      teacher_id: null,
    }));
  } else if (isWithoutTeacher) {
    data = fetched.map((row) => ({
      ...row,
      grade: (row as { grade?: string | null }).grade ?? null,
      enrollment_status: (row as { enrollment_status?: string }).enrollment_status ?? "enrolled",
      teacher_id: (row as { teacher_id?: string | null }).teacher_id ?? null,
    }));
  } else {
    data = fetched.map((row) => ({
      ...row,
      teacher_id: (row as { teacher_id?: string | null }).teacher_id ?? null,
    }));
  }
  return { data, error: null };
}

/** GET /api/admin/teachers 와 동일한 JSON 배열 */
export async function loadAdminTeachersList(
  supabase: SupabaseClient
): Promise<{
  data: { id: string; full_name: string | null; email: string | null }[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("role", "teacher")
    .order("full_name");

  if (error) return { data: [], error: error.message };
  return { data: data ?? [], error: null };
}