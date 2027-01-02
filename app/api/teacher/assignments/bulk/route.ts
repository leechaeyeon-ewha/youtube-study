import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/requireRole";
import { bulkAssignVideosToStudent } from "@/lib/teacher/bulkAssignToStudent";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** 강사 전용: 담당 학생에게 여러 영상 일괄 배정 */
export async function POST(req: Request) {
  const teacher = await requireTeacher(req);
  if (!teacher) {
    return NextResponse.json({ error: "강사만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  const body = await req.json().catch(() => ({}));
  const studentId = typeof body.student_id === "string" ? body.student_id.trim() : "";
  const rawIds = body.video_ids;
  const videoIds = Array.isArray(rawIds)
    ? rawIds.filter((id): id is string => typeof id === "string")
    : [];

  if (!studentId || videoIds.length === 0) {
    return NextResponse.json(
      { error: "student_id와 video_ids 배열을 지정해 주세요." },
      { status: 400 }
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: student } = await supabase
    .from("profiles")
    .select("id, teacher_id")
    .eq("id", studentId)
    .eq("role", "student")
    .single();

  if (!student || (student as { teacher_id?: string | null }).teacher_id !== teacher.id) {
    return NextResponse.json({ error: "해당 학생에게 배정할 권한이 없습니다." }, { status: 403 });
  }

  const result = await bulkAssignVideosToStudent(supabase, studentId, videoIds);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    inserted: result.inserted,
    skipped: result.skipped,
    ids: result.assignmentIds,
  });
}