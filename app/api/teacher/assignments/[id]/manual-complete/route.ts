import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/requireRole";
import {
  assignmentBelongsToTeacher,
  setAssignmentManualComplete,
} from "@/lib/manualCompleteAssignment";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const teacher = await requireTeacher(req);
  if (!teacher) {
    return NextResponse.json({ error: "강사만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  const { id: assignmentId } = await params;
  if (!assignmentId) {
    return NextResponse.json({ error: "배정 ID가 필요합니다." }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  if (typeof body.marked !== "boolean") {
    return NextResponse.json({ error: "marked(boolean)가 필요합니다." }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const allowed = await assignmentBelongsToTeacher(supabase, assignmentId, teacher.id);
  if (!allowed) {
    return NextResponse.json({ error: "해당 배정을 수정할 권한이 없습니다." }, { status: 403 });
  }

  const result = await setAssignmentManualComplete(supabase, {
    assignmentId,
    marked: body.marked,
    actorProfileId: teacher.id,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}