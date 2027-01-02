import { NextResponse } from "next/server";
import {
  authenticateUserFromRequest,
  createServiceSupabase,
  fetchOwnedAssignment,
  fetchProfileAccessForUser,
  gateWatchProgressFromAccess,
} from "@/lib/progress/studentWatchService";
import { jsonIfWatchProgressBlocked } from "@/lib/progress/watchProgressGateResponse";

const LOG_PREFIX = "[watch-start API]";

/** 진도 1% 이상이 된 시점에 한 번만 assignments.started_at 기록 (이미 있으면 덮어쓰지 않음). 동시에 watch_starts 테이블에 학습 시작 시각 1건 INSERT (관리자 시청 상세에서 목록 표시용). */
export async function POST(req: Request) {
  const user = await authenticateUserFromRequest(req);
  if (!user) {
    console.error(LOG_PREFIX, "인증 실패");
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  let body: { assignmentId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const assignmentId = body?.assignmentId;
  if (!assignmentId || typeof assignmentId !== "string") {
    return NextResponse.json({ error: "assignmentId가 필요합니다." }, { status: 400 });
  }

  const [accessResult, ownedPrimary] = await Promise.all([
    fetchProfileAccessForUser(service, user.id),
    fetchOwnedAssignment(service, assignmentId, user.id, "id, user_id, started_at"),
  ]);

  const gate = accessResult.error
    ? ("db_error" as const)
    : gateWatchProgressFromAccess(accessResult.access);
  const blocked = jsonIfWatchProgressBlocked(gate);
  if (blocked) return blocked;

  let { data: row, error: fetchErr } = ownedPrimary;

  if (
    fetchErr &&
    (fetchErr.includes("started_at") || fetchErr.includes("does not exist"))
  ) {
    const fallback = await fetchOwnedAssignment(service, assignmentId, user.id, "id, user_id");
    row = fallback.data;
    fetchErr = fallback.error;
  }

  if (fetchErr || !row) {
    console.error(LOG_PREFIX, "assignments 조회 실패:", fetchErr);
    return NextResponse.json({ error: "해당 과제를 찾을 수 없습니다." }, { status: 403 });
  }

  const now = new Date().toISOString();
  const hasStartedAtColumn = Object.prototype.hasOwnProperty.call(row, "started_at");
  const startedAt = row.started_at as string | null | undefined;
  const isFirstTime =
    hasStartedAtColumn && (startedAt == null || startedAt === "");

  if (isFirstTime) {
    const { data: updatedRows, error: updateErr } = await service
      .from("assignments")
      .update({ started_at: now })
      .eq("id", assignmentId)
      .eq("user_id", user.id)
      .is("started_at", null)
      .select("id");

    if (updateErr) {
      const noColumn =
        updateErr.message?.includes("started_at") ||
        updateErr.code === "42703";
      if (!noColumn) {
        return NextResponse.json({ error: "기록에 실패했습니다." }, { status: 500 });
      }
    } else if ((updatedRows ?? []).length === 0) {
      console.warn(LOG_PREFIX, "started_at 업데이트 0행 (이미 기록됨)");
    }
  }

  const { data: startRows, error: insertErr } = await service
    .from("watch_starts")
    .insert({ assignment_id: assignmentId, started_at: now })
    .select("id");

  if (insertErr) {
    console.error(LOG_PREFIX, "watch_starts INSERT 실패:", insertErr.message);
    return NextResponse.json({ error: "기록에 실패했습니다." }, { status: 500 });
  }
  if ((startRows ?? []).length === 0) {
    return NextResponse.json({ error: "기록에 실패했습니다." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, alreadyRecorded: !isFirstTime });
}