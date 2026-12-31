import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { Pool } from "pg";
import {
  aggregateAssignSummaryWithSupabase,
  type AssignSummaryEntry,
} from "@/lib/admin/aggregateAssignSummary";
import { requireAdmin } from "@/lib/auth/requireRole";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const LOG_PREFIX = "[assign-summary]";

const SUMMARY_SQL = `
SELECT a.user_id,
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE (a.is_completed OR a.manual_completed_at IS NOT NULL))::int AS completed,
       COUNT(*) FILTER (WHERE a.is_priority = true)::int AS priority
FROM public.assignments a
INNER JOIN public.videos v ON v.id = a.video_id AND v.deleted_at IS NULL
GROUP BY a.user_id
`;

function rowsToByUser(
  rows: { user_id: string; total: number; completed: number; priority: number }[]
): Record<string, AssignSummaryEntry> {
  const byUser: Record<string, AssignSummaryEntry> = {};
  for (const row of rows) {
    byUser[row.user_id] = {
      total: row.total,
      completed: row.completed,
      priority: row.priority,
    };
  }
  return byUser;
}

async function aggregateWithPg(): Promise<Record<string, AssignSummaryEntry> | null> {
  const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;
  if (!databaseUrl) return null;

  const pool = new Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    const result = await pool.query<{
      user_id: string;
      total: number;
      completed: number;
      priority: number;
    }>(SUMMARY_SQL);
    return rowsToByUser(result.rows);
  } finally {
    await pool.end();
  }
}

export type { AssignSummaryEntry };

/** 관리자: 학생별 배정 건수·완료·우선 학습 집계 */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "관리자만 접근할 수 있습니다." }, { status: 401 });
  }

  try {
    let byUser = await aggregateWithPg();
    if (byUser === null) {
      if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      byUser = await aggregateAssignSummaryWithSupabase(supabase);
    }
    return NextResponse.json({ ok: true, byUser });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(LOG_PREFIX, "aggregate failed:", message);
    return NextResponse.json({ error: message, ok: false }, { status: 500 });
  }
}