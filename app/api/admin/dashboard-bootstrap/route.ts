import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  loadAdminStudentsForDashboard,
  loadAdminTeachersList,
} from "@/lib/adminDashboardBootstrapData";
import { requireAdmin } from "@/lib/auth/requireRole";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** 관리자 대시보드: students + teachers (각각 기존 단일 API와 동일 payload) */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "관리자만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const [studentsResult, teachersResult] = await Promise.all([
    loadAdminStudentsForDashboard(supabase),
    loadAdminTeachersList(supabase),
  ]);

  if (studentsResult.error) {
    return NextResponse.json({ error: studentsResult.error }, { status: 500 });
  }
  if (teachersResult.error) {
    return NextResponse.json({ error: teachersResult.error }, { status: 500 });
  }

  return NextResponse.json({
    students: studentsResult.data,
    teachers: teachersResult.data,
  });
}