/**
 * 시청 페이지 탭 이탈/복귀 시 재생 위치 sessionStorage 보조 저장.
 */

const KEY_PREFIX = "youtube_study_watch_pos:";
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

const NEAR_END_SEC = 30;
const NEAR_END_RATIO = 0.97;

function storageKey(assignmentId: string): string {
  return `${KEY_PREFIX}${assignmentId}`;
}

export function saveWatchSessionPosition(assignmentId: string, currentTimeSec: number): void {
  if (typeof window === "undefined" || !assignmentId?.trim()) return;
  if (!Number.isFinite(currentTimeSec) || currentTimeSec < 0) return;
  try {
    sessionStorage.setItem(
      storageKey(assignmentId),
      JSON.stringify({ t: currentTimeSec, at: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function readWatchSessionPosition(assignmentId: string): number | null {
  if (typeof window === "undefined" || !assignmentId?.trim()) return null;
  try {
    const raw = sessionStorage.getItem(storageKey(assignmentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { t?: number; at?: number };
    const at = Number(parsed.at);
    if (!Number.isFinite(at) || Date.now() - at > MAX_AGE_MS) {
      sessionStorage.removeItem(storageKey(assignmentId));
      return null;
    }
    const t = Number(parsed.t);
    return Number.isFinite(t) && t >= 0 ? t : null;
  } catch {
    return null;
  }
}

export type WatchStartPositionOptions = {
  /** 자동·수동 완료 포함 */
  isEffectivelyComplete: boolean;
  progressPercent: number;
  durationSec?: number | null;
};

/** 완료한 강을 끝 지점에서 다시 열 때 0초부터 시작할지 */
export function shouldRestartCompletedWatchFromStart(
  positionSec: number,
  options: WatchStartPositionOptions
): boolean {
  if (!options.isEffectivelyComplete) return false;
  const pos = Number.isFinite(positionSec) && positionSec >= 0 ? positionSec : 0;
  const duration = options.durationSec;

  if (duration != null && Number.isFinite(duration) && duration > 0) {
    if (pos >= duration - NEAR_END_SEC) return true;
    if (pos / duration >= NEAR_END_RATIO) return true;
    return false;
  }

  return options.progressPercent >= NEAR_END_RATIO * 100;
}

/** 재생 준비 후 끝 프레임에 붙은 seek 보정(플레이어 onReady용) */
export function clampSeekAwayFromVideoEnd(positionSec: number, durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return positionSec;
  if (!Number.isFinite(positionSec) || positionSec < 0) return 0;
  if (positionSec >= durationSec - 1) return 0;
  if (positionSec >= durationSec - NEAR_END_SEC) return 0;
  if (positionSec / durationSec >= NEAR_END_RATIO) return 0;
  return positionSec;
}

/** DB last_position과 sessionStorage 중 더 큰 값(초), 완료·끝 지점이면 0 */
export function resolveWatchStartPosition(
  assignmentId: string,
  dbLastPosition: number,
  options?: WatchStartPositionOptions
): number {
  const db = Number.isFinite(dbLastPosition) && dbLastPosition >= 0 ? dbLastPosition : 0;
  const session = readWatchSessionPosition(assignmentId);
  const merged = session == null ? db : Math.max(db, session);

  if (options && shouldRestartCompletedWatchFromStart(merged, options)) {
    clearWatchSessionPosition(assignmentId);
    return 0;
  }
  return merged;
}

export function clearWatchSessionPosition(assignmentId: string): void {
  if (typeof window === "undefined" || !assignmentId?.trim()) return;
  try {
    sessionStorage.removeItem(storageKey(assignmentId));
  } catch {
    // ignore
  }
}