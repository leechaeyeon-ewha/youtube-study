import { NextResponse } from "next/server";
import {
  authenticateUserFromRequest,
  createServiceSupabase,
  fetchOwnedAssignment,
  fetchProfileAccessForUser,
  gateWatchProgressFromAccess,
  updateOwnedAssignment,
} from "@/lib/progress/studentWatchService";
import { jsonIfWatchProgressBlocked } from "@/lib/progress/watchProgressGateResponse";

/**
 * 학생이 시청 페이지에 들어왔을 때, 해당 assignment의 진도/위치 필드가 null이면
 * 즉시 기본값으로 정규화해 기존 데이터 정합성을 복구합니다.
 * started_at은 건드리지 않아 '미시청' 상태를 유지합니다.
 */
export async function POST(req: Request) {
  const user = await authenticateUserFromRequest(req);
  if (!user) {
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

  const [accessResult, owned] = await Promise.all([
    fetchProfileAccessForUser(service, user.id),
    fetchOwnedAssignment(
      service,
      assignmentId,
      user.id,
      "id, progress_percent, last_position, is_completed, last_watched_at, started_at"
    ),
  ]);

  const gate = accessResult.error
    ? ("db_error" as const)
    : gateWatchProgressFromAccess(accessResult.access);
  const blocked = jsonIfWatchProgressBlocked(gate);
  if (blocked) return blocked;

  const { data: row, error: fetchErr } = owned;
  if (fetchErr || !row) {
    return NextResponse.json(
      { error: fetchErr ?? "해당 과제를 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const needFix =
    row.progress_percent == null || row.last_position == null || row.is_completed == null;

  if (!needFix) {
    return NextResponse.json({ ok: true, normalized: false });
  }

  const { rows, error: updateErr } = await updateOwnedAssignment(service, assignmentId, user.id, {
    progress_percent: row.progress_percent ?? 0,
    last_position: row.last_position ?? 0,
    is_completed: row.is_completed ?? false,
  });

  if (updateErr) {
    return NextResponse.json({ error: updateErr }, { status: 500 });
  }
  if (rows.length === 0) {
    return NextResponse.json({ error: "해당 과제를 찾을 수 없습니다." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, normalized: true });
}