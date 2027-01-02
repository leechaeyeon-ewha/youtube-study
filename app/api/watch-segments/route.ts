import { NextResponse } from "next/server";
import {
  authenticateUserFromRequest,
  createServiceSupabase,
  fetchOwnedAssignment,
  fetchProfileAccessForUser,
  gateWatchProgressFromAccess,
} from "@/lib/progress/studentWatchService";
import { jsonIfWatchProgressBlocked } from "@/lib/progress/watchProgressGateResponse";

/** 학생: 본인 배정에 한해 시청 구간(몇 분~몇 분) 저장. 스킵 허용 시 플레이어에서 호출 */
export async function POST(req: Request) {
  const user = await authenticateUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  let body: { assignmentId?: string; segments?: { start_sec: number; end_sec: number }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const assignmentId = body?.assignmentId;
  if (!assignmentId || typeof assignmentId !== "string") {
    return NextResponse.json({ error: "assignmentId가 필요합니다." }, { status: 400 });
  }
  const segments = body?.segments;
  if (!Array.isArray(segments) || segments.length === 0) {
    return NextResponse.json({ ok: true });
  }

  const [accessResult, owned] = await Promise.all([
    fetchProfileAccessForUser(service, user.id),
    fetchOwnedAssignment(service, assignmentId, user.id, "id"),
  ]);

  const gate = accessResult.error
    ? ("db_error" as const)
    : gateWatchProgressFromAccess(accessResult.access);
  const blocked = jsonIfWatchProgressBlocked(gate);
  if (blocked) return blocked;

  if (owned.error || !owned.data) {
    return NextResponse.json(
      { error: owned.error ?? "해당 과제를 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const rows = segments
    .filter(
      (s): s is { start_sec: number; end_sec: number } =>
        typeof s?.start_sec === "number" &&
        typeof s?.end_sec === "number" &&
        Number.isFinite(s.start_sec) &&
        Number.isFinite(s.end_sec) &&
        s.start_sec >= 0 &&
        s.end_sec > s.start_sec
    )
    .map((s) => ({
      assignment_id: assignmentId,
      start_sec: s.start_sec,
      end_sec: s.end_sec,
    }));

  if (rows.length === 0) {
    return NextResponse.json({ ok: true });
  }

  const { data, error: insertErr } = await service.from("watch_segments").insert(rows).select("id");

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }
  if ((data ?? []).length === 0) {
    return NextResponse.json({ error: "시청 구간을 저장하지 못했습니다." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}