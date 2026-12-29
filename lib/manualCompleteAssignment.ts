import type { SupabaseClient } from "@supabase/supabase-js";

export async function assignmentBelongsToTeacher(
  supabase: SupabaseClient,
  assignmentId: string,
  teacherId: string
): Promise<boolean> {
  const { data: row } = await supabase
    .from("assignments")
    .select("user_id")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!row) return false;
  const userId = (row as { user_id: string }).user_id;
  const { data: student } = await supabase
    .from("profiles")
    .select("teacher_id")
    .eq("id", userId)
    .eq("role", "student")
    .maybeSingle();
  if (!student) return false;
  return (student as { teacher_id?: string | null }).teacher_id === teacherId;
}

export async function setAssignmentManualComplete(
  supabase: SupabaseClient,
  opts: { assignmentId: string; marked: boolean; actorProfileId: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { assignmentId, marked, actorProfileId } = opts;

  const { data: existing, error: fetchErr } = await supabase
    .from("assignments")
    .select("id")
    .eq("id", assignmentId)
    .maybeSingle();

  if (fetchErr) return { ok: false, error: fetchErr.message };
  if (!existing?.id) return { ok: false, error: "해당 배정을 찾을 수 없습니다." };

  const patch = marked
    ? { manual_completed_at: new Date().toISOString(), manual_completed_by: actorProfileId }
    : { manual_completed_at: null, manual_completed_by: null };

  const { error: updateErr } = await supabase.from("assignments").update(patch).eq("id", assignmentId);

  if (updateErr) return { ok: false, error: updateErr.message };
  return { ok: true };
}