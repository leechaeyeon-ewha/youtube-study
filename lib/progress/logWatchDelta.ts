import {
  PROGRESS_MAX_PLAYBACK_RATE,
  WATCH_DELTA_BUFFER_SEC,
} from "@/lib/progress/playbackRatePolicy";
import { totalWatchedSeconds, type WatchedInterval } from "@/lib/watchIntervals";

const LOG_PREFIX = "[progress/watch-delta]";

export function logWatchIntervalDelta(opts: {
  assignmentId: string;
  userId: string;
  stored: WatchedInterval[];
  merged: WatchedInterval[];
  lastWatchedAt: string | null | undefined;
}): void {
  const storedSec = totalWatchedSeconds(opts.stored);
  const mergedSec = totalWatchedSeconds(opts.merged);
  const delta = mergedSec - storedSec;
  if (delta <= 0) return;

  const t = opts.lastWatchedAt ? Date.parse(opts.lastWatchedAt) : NaN;
  const elapsedSec = Number.isFinite(t)
    ? Math.max(1, (Date.now() - t) / 1000)
    : 30;
  const maxAllowed =
    elapsedSec * PROGRESS_MAX_PLAYBACK_RATE + WATCH_DELTA_BUFFER_SEC;

  if (delta > maxAllowed) {
    console.warn(LOG_PREFIX, "suspicious interval growth (not rejected)", {
      assignmentId: opts.assignmentId,
      userId: opts.userId,
      deltaSec: Math.round(delta * 100) / 100,
      elapsedSec: Math.round(elapsedSec),
      maxAllowedSec: Math.round(maxAllowed * 100) / 100,
      maxPlaybackRate: PROGRESS_MAX_PLAYBACK_RATE,
    });
  }
}