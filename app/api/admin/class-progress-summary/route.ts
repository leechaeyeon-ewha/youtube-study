import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { Pool } from "pg";
import {
  aggregateClassProgressWithSupabase,
  type ClassProgressAggregateResult,
} from "@/lib/admin/aggregateClassProgress";
import { requireAdmin } from "@/lib/auth/requireRole";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const LOG_PREFIX = "[class-progress-summary]";

const CLASS_PROGRESS_SQL = `
SELECT p.class_id AS class_id,
       ROUND(AVG(a.progress_percent)::numeric, 1) AS avg_progress
FROM public.assignments a
INNER JOIN public.profiles p ON p.id = a.user_id
INNER JOIN public.videos v ON v.id = a.video_id AND v.deleted_at IS NULL
WHERE p.class_id IS NOT NULL
GROUP BY p.class_id
`;

const CLASS_ASSIGNMENT_COUNT_SQL = `
SELECT p.class_id AS class_id,
       COUNT(*)::int AS assignment_count
FROM public.assignments a
INNER JOIN public.profiles p ON p.id = a.user_id
INNER JOIN public.videos v ON v.id = a.video_id AND v.deleted_at IS NULL
WHERE p.class_id IS NOT NULL
GROUP BY p.class_id
`;

function rowsToAggregate(
  avgRows: { class_id: string; avg_progress: number | string }[],
  countRows: { class_id: string; assignment_count: number | string }[]
): ClassProgressAggregateResult {
  const classProgress: Record<string, number> = {};
  const classAssignmentCounts: Record<string, number> = {};
  for (const row of avgRows) {
    classProgress[row.class_id] = Number(row.avg_progress);
  }
  for (const row of countRows) {
    classAssignmentCounts[row.class_id] = Number(row.assignment_count);
  }
  return { classProgress, classAssignmentCounts };
}

/** DATABASE_URL이 있으면 SQL GROUP BY로 집계 (권장) */
async function aggregateWithPg(): Promise<ClassProgressAggregateResult | null> {
  const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;
  if (!databaseUrl) return null;

  const pool = new Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    const [avgResult, countResult] = await Promise.all([
      pool.query<{ class_id: string; avg_progress: string }>(CLASS_PROGRESS_SQL),
      pool.query<{ class_id: string; assignment_count: string }>(CLASS_ASSIGNMENT_COUNT_SQL),
    ]);
    return rowsToAggregate(avgResult.rows, countResult.rows);
  } finally {
    await pool.end();
  }
}

/** 관리자 전용: 반(class_id)별 assignments.progress_percent 평균 */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "관리자만 접근할 수 있습니다." }, { status: 401 });
  }

  try {
    let result = await aggregateWithPg();
    if (result === null) {
      if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      result = await aggregateClassProgressWithSupabase(supabase);
    }
    return NextResponse.json({
      ok: true,
      classProgress: result.classProgress,
      classAssignmentCounts: result.classAssignmentCounts,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(LOG_PREFIX, "aggregate failed:", message);
    return NextResponse.json({ error: message, ok: false }, { status: 500 });
  }
}