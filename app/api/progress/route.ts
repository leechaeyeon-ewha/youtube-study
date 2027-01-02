import { NextResponse } from "next/server";
import { logWatchIntervalDelta } from "@/lib/progress/logWatchDelta";
import {
  authenticateUserFromRequest,
  createServiceSupabase,
  fetchOwnedAssignment,
  fetchProfileAccessForUser,
  gateWatchProgressFromAccess,
  updateOwnedAssignment,
  videoDurationSecFromAssignmentRow,
} from "@/lib/progress/studentWatchService";
import { jsonIfWatchProgressBlocked } from "@/lib/progress/watchProgressGateResponse";
import {
  COMPLETE_THRESHOLD_PERCENT,
  mergeIntervals,
  normalizeIntervals,
  percentFromIntervals,
  type WatchedInterval,
} from "@/lib/watchIntervals";

const TOUCH_THROTTLE_MS = 30_000;

const ASSIGNMENT_SELECT =
  "id, progress_percent, last_position, is_completed, watched_intervals, last_watched_at, videos(duration_sec)";

const ASSIGNMENT_SELECT_NO_DURATION =
  "id, progress_percent, last_position, is_completed, watched_intervals, last_watched_at";

function serverNow(): string {
  return new Date().toISOString();
}

function resolveNextLastPosition(
  lastPosition: number | undefined,
  storedLastPosition: unknown
): number {
  if (lastPosition != null) return Number(lastPosition);
  return Number(storedLastPosition ?? 0);
}

function shouldThrottleTouch(lastWatchedAt: string | null | undefined): boolean {
  if (!lastWatchedAt) return false;
  const t = Date.parse(lastWatchedAt);
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < TOUCH_THROTTLE_MS;
}

export async function POST(req: Request) {
  const user = await authenticateUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  const userId = user.id;

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }
  const db = service;

  let body: {
    assignmentId?: string;
    progress_percent?: number;
    is_completed?: boolean;
    last_position?: number;
    last_watched_at?: string;
    watched_intervals?: unknown;
    duration_sec?: number;
    isReviewMode?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }

  const rawAssignmentId = body?.assignmentId;
  if (typeof rawAssignmentId !== "string" || !rawAssignmentId) {
    return NextResponse.json({ error: "assignmentId가 필요합니다." }, { status: 400 });
  }
  const assignmentId = rawAssignmentId;

  const lastPosition = body?.last_position;
  const incomingIntervals = normalizeIntervals(body?.watched_intervals);
  const useIntervalPath = incomingIntervals.length > 0;

  if (lastPosition != null && (!Number.isFinite(Number(lastPosition)) || Number(lastPosition) < 0)) {
    return NextResponse.json({ error: "last_position이 올바르지 않습니다." }, { status: 400 });
  }

  const [accessResult, assignPrimary] = await Promise.all([
    fetchProfileAccessForUser(db, userId),
    fetchOwnedAssignment(db, assignmentId, userId, ASSIGNMENT_SELECT),
  ]);

  const gate = accessResult.error
    ? ("db_error" as const)
    : gateWatchProgressFromAccess(accessResult.access);
  const blocked = jsonIfWatchProgressBlocked(gate);
  if (blocked) return blocked;

  let { data: row, error: fetchErr } = assignPrimary;
  if (
    fetchErr &&
    (fetchErr.includes("duration_sec") ||
      fetchErr.includes("does not exist") ||
      fetchErr.includes("videos"))
  ) {
    const fallback = await fetchOwnedAssignment(
      db,
      assignmentId,
      userId,
      ASSIGNMENT_SELECT_NO_DURATION
    );
    row = fallback.data;
    fetchErr = fallback.error;
  }
  if (fetchErr || !row) {
    return NextResponse.json(
      { error: fetchErr ?? "해당 과제를 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const needNormalize =
    row.progress_percent == null || row.last_position == null || row.is_completed == null;
  if (needNormalize) {
    await updateOwnedAssignment(db, assignmentId, userId, {
      progress_percent: row.progress_percent ?? 0,
      last_position: row.last_position ?? 0,
      is_completed: row.is_completed ?? false,
    });
    row.progress_percent = row.progress_percent ?? 0;
    row.last_position = row.last_position ?? 0;
    row.is_completed = row.is_completed ?? false;
  }

  const nextLastPosition = resolveNextLastPosition(lastPosition, row.last_position);

  async function touchOnly(): Promise<NextResponse> {
    const touchPayload = {
      last_watched_at: serverNow(),
      last_position: nextLastPosition,
    };
    const { rows, error } = await updateOwnedAssignment(
      db,
      assignmentId,
      userId,
      touchPayload
    );
    if (error) return NextResponse.json({ error }, { status: 500 });
    if (rows.length === 0) {
      return NextResponse.json({ error: "해당 과제를 찾을 수 없습니다." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, touch_only: true });
  }

  if (!useIntervalPath) {
    if (
      !shouldThrottleTouch(row.last_watched_at as string | null) &&
      Math.abs(nextLastPosition - Number(row.last_position ?? 0)) < 1
    ) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    return touchOnly();
  }

  const stored = normalizeIntervals(row.watched_intervals);
  const merged: WatchedInterval[] = mergeIntervals([...stored, ...incomingIntervals]);

  logWatchIntervalDelta({
    assignmentId,
    userId,
    stored,
    merged,
    lastWatchedAt: row.last_watched_at as string | null,
  });

  const durationSec = videoDurationSecFromAssignmentRow(row);
  const wasCompleted = row.is_completed === true;
  const storedPercent = Number(row.progress_percent ?? 0);

  let updatePayload: Record<string, unknown> = {
    watched_intervals: merged,
    last_position: nextLastPosition,
    last_watched_at: serverNow(),
  };

  let ltePercent: number | undefined;

  if (durationSec != null) {
    const calculatedPercent = percentFromIntervals(merged, durationSec);
    const progress_percent = Math.min(100, Math.max(storedPercent, calculatedPercent));
    const newCompleted = wasCompleted || calculatedPercent >= COMPLETE_THRESHOLD_PERCENT;

    const needsProgressSync =
      Math.abs(progress_percent - storedPercent) >= 0.01 || newCompleted !== wasCompleted;

    if (
      JSON.stringify(merged) === JSON.stringify(stored) &&
      !needsProgressSync &&
      Math.abs(nextLastPosition - Number(row.last_position ?? 0)) < 1 &&
      body?.isReviewMode !== true
    ) {
      if (!shouldThrottleTouch(row.last_watched_at as string | null)) {
        return touchOnly();
      }
      return NextResponse.json({ ok: true, skipped: true });
    }

    updatePayload = {
      ...updatePayload,
      progress_percent: Math.min(100, progress_percent),
      is_completed: newCompleted,
    };
    ltePercent = progress_percent;
  } else {
    if (
      JSON.stringify(merged) === JSON.stringify(stored) &&
      Math.abs(nextLastPosition - Number(row.last_position ?? 0)) < 1
    ) {
      if (!shouldThrottleTouch(row.last_watched_at as string | null)) {
        return touchOnly();
      }
      return NextResponse.json({ ok: true, skipped: true });
    }
  }

  let { rows, error: updateErr } = await updateOwnedAssignment(
    db,
    assignmentId,
    userId,
    updatePayload,
    ltePercent != null ? { lteProgressPercent: ltePercent } : undefined
  );

  if (
    updateErr &&
    (updateErr.includes("watched_intervals") || updateErr.includes("does not exist"))
  ) {
    const legacyPayload = { ...updatePayload };
    delete legacyPayload.watched_intervals;
    const retry = await updateOwnedAssignment(
      db,
      assignmentId,
      userId,
      legacyPayload,
      ltePercent != null ? { lteProgressPercent: ltePercent } : undefined
    );
    rows = retry.rows;
    updateErr = retry.error;
  }

  if (updateErr) {
    return NextResponse.json({ error: updateErr }, { status: 500 });
  }

  if (rows.length === 0) {
    const retryTouch = await touchOnly();
    if (retryTouch.status !== 200) return retryTouch;
    return NextResponse.json({
      ok: true,
      progress_unchanged: true,
      completion_deferred: durationSec == null,
    });
  }

  return NextResponse.json({
    ok: true,
    completion_deferred: durationSec == null && !wasCompleted,
  });
}