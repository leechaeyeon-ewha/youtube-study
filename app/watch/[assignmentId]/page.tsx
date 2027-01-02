"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { ASSIGNMENT_SELECT_WATCH, ASSIGNMENT_SELECT_WATCH_FALLBACK } from "@/lib/assignments";
import { normalizeIntervals, type WatchedInterval } from "@/lib/watchIntervals";
import { fetchStudentAssignmentsList, invalidateStudentAssignmentsCache } from "@/lib/studentAssignmentsCache";
import { resolveWatchStartPosition } from "@/lib/watchSessionRestore";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { type StudentAssignmentRow } from "@/lib/student/assignmentModel";
import {
  filterAssignmentsInSameListScope,
  getNextAssignmentInWatchSequence,
  sortWatchLectureRows,
} from "@/lib/student/watchSequence";
import WatchPageBody from "@/components/watch/WatchPageBody";
import YoutubePlayer from "@/components/YoutubePlayer";
import LoadingSpinner from "@/components/LoadingSpinner";

interface Video {
  id: string;
  title: string;
  video_id: string;
  deleted_at?: string | null;
  course_id?: string | null;
  duration_sec?: number | null;
}

interface AssignmentRow {
  id: string;
  is_completed: boolean;
  manual_completed_at?: string | null;
  progress_percent?: number;
  last_position?: number;
  prevent_skip?: boolean;
  watched_intervals?: unknown;
  videos: Video | null;
}

interface PlayContext {
  assignmentId: string;
  startPosition: number;
  watchedIntervals: WatchedInterval[];
  progressPercent: number;
  preventSkip: boolean;
}

/** URL의 assignmentId가 유효한 문자열인지 검사 후 반환. 유효하지 않으면 null */
function parseAssignmentId(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const s = typeof raw === "string" ? raw.trim() : String(raw).trim();
  if (s.length === 0) return null;
  return s;
}

function startedAtDebug(...args: unknown[]) {
  if (process.env.NODE_ENV === "development") {
    console.log(...args);
  }
}

function startedAtDebugWarn(...args: unknown[]) {
  if (process.env.NODE_ENV === "development") {
    console.warn(...args);
  }
}

function startedAtDebugError(...args: unknown[]) {
  if (process.env.NODE_ENV === "development") {
    console.error(...args);
  }
}

async function fetchAssignmentForWatch(
  id: string,
  userId: string
): Promise<{ row: AssignmentRow | null; error: string | null }> {
  if (!supabase) {
    return { row: null, error: "Supabase가 설정되지 않았습니다." };
  }

  const { data: firstData, error: firstError } = await supabase
    .from("assignments")
    .select(ASSIGNMENT_SELECT_WATCH)
    .eq("id", id)
    .eq("user_id", userId)
    .single();

  if (
    firstError &&
    (firstError.message?.includes("watched_intervals") ||
      firstError.message?.includes("duration_sec") ||
      firstError.message?.includes("manual_completed_at") ||
      firstError.message?.includes("does not exist"))
  ) {
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("assignments")
      .select(ASSIGNMENT_SELECT_WATCH_FALLBACK)
      .eq("id", id)
      .eq("user_id", userId)
      .single();
    if (fallbackError || !fallbackData) {
      return { row: null, error: fallbackError?.message ?? "과제를 찾을 수 없습니다." };
    }
    return { row: fallbackData as AssignmentRow, error: null };
  }

  if (firstError || !firstData) {
    return { row: null, error: firstError?.message ?? "과제를 찾을 수 없습니다." };
  }
  return { row: firstData as AssignmentRow, error: null };
}

export default function WatchPage() {
  const { accessToken, userId } = useAuth();
  const params = useParams();
  const assignmentId = parseAssignmentId(params?.assignmentId);

  const [mounted, setMounted] = useState(false);
  const [assignment, setAssignment] = useState<AssignmentRow | null>(null);
  const [playContext, setPlayContext] = useState<PlayContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startedAtToast, setStartedAtToast] = useState<string | null>(null);
  const [allAssignments, setAllAssignments] = useState<StudentAssignmentRow[]>([]);

  const recordedAssignmentIdsRef = useRef<Set<string>>(new Set());
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadDoneRef = useRef(false);
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const handleRecordStartedAt = useCallback(async () => {
    const id = assignmentId as string | null;

    startedAtDebug("[started_at] 1. 재생 감지됨 (started_at 기록 트리거)");
    startedAtDebug("[started_at] 2. assignmentId 유효 여부:", !!id, "값:", id ?? "(null)");

    if (!id || !supabase) {
      startedAtDebugWarn("[started_at] 중단: assignmentId 없음 또는 supabase 없음");
      return;
    }
    if (recordedAssignmentIdsRef.current.has(id)) {
      startedAtDebug("[started_at] 이미 이 배정에 대해 기록 요청함, 스킵");
      return;
    }
    recordedAssignmentIdsRef.current.add(id);

    startedAtDebug("[started_at] 3. accessToken 확인 중...");
    if (!accessToken) {
      startedAtDebugWarn("[started_at] 중단: accessToken 없음");
      setStartedAtToast("로그인 세션이 없습니다.");
      recordedAssignmentIdsRef.current.delete(id);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => setStartedAtToast(null), 5000);
      return;
    }
    startedAtDebug("[started_at] 4. token 있음:", !!accessToken);

    startedAtDebug("[started_at] 5. DB 업데이트 시도 중... (POST /api/watch-start)");
    startedAtDebug("[started_at] 6. 배정(assignment) 행 존재: 시청 페이지 진입 시 이미 조회됨 → 현재 페이지면 행 존재함");

    try {
      const res = await fetch("/api/watch-start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ assignmentId: id as string }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        alreadyRecorded?: boolean;
      };

      if (!res.ok) {
        startedAtDebugError("[started_at] API 응답 실패:", res.status, data);
        const errMsg = data.error ?? "시작 시간 기록에 실패했습니다.";
        setStartedAtToast(errMsg);
        recordedAssignmentIdsRef.current.delete(id);
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => setStartedAtToast(null), 5000);
        return;
      }

      startedAtDebug("[started_at] 7. 성공:", data.alreadyRecorded ? "이미 기록됨" : "새로 기록됨");
    } catch (e) {
      startedAtDebugError("[started_at] fetch 예외:", e);
      setStartedAtToast("시작 시간 기록 중 오류가 발생했습니다.");
      recordedAssignmentIdsRef.current.delete(id);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => setStartedAtToast(null), 5000);
    }
  }, [assignmentId, accessToken]);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      invalidateStudentAssignmentsCache();
    };
  }, []);

  useEffect(() => {
    initialLoadDoneRef.current = false;
    setPlayContext(null);
    setAssignment(null);
    setLoading(true);
    setError(null);
  }, [assignmentId]);

  useEffect(() => {
    if (!assignmentId) {
      setError("잘못된 경로입니다.");
      setLoading(false);
      return;
    }
    if (!supabase) {
      setError("Supabase가 설정되지 않았습니다.");
      setLoading(false);
      return;
    }
    if (!userId) return;

    const id = assignmentId as string;
    let cancelled = false;

    async function load() {
      const { row, error: fetchError } = await fetchAssignmentForWatch(id, userId!);
      if (cancelled) return;

      if (fetchError || !row) {
        setError(fetchError ?? "과제를 찾을 수 없습니다.");
        setLoading(false);
        initialLoadDoneRef.current = false;
        return;
      }

      setAssignment(row);

      const dbLast = typeof row.last_position === "number" ? row.last_position : 0;
      const durationSec = row.videos?.duration_sec ?? null;
      const startPosition = resolveWatchStartPosition(id, dbLast, {
        isEffectivelyComplete: isAssignmentEffectivelyComplete(row),
        progressPercent: row.progress_percent ?? 0,
        durationSec,
      });
      setPlayContext({
        assignmentId: id,
        startPosition,
        watchedIntervals: normalizeIntervals(row.watched_intervals),
        progressPercent: row.progress_percent ?? 0,
        preventSkip: row.prevent_skip !== false,
      });
      setLoading(false);
      initialLoadDoneRef.current = true;

      const needNormalize =
        row.progress_percent == null ||
        row.last_position == null ||
        row.is_completed == null;

      if (needNormalize) {
        const token = accessTokenRef.current;
        if (token) {
          fetch("/api/watch-ensure-progress", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ assignmentId: id }),
          }).catch(() => {});
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [assignmentId, userId]);

  useEffect(() => {
    if (!assignmentId || !userId || !accessToken) return;
    if (!initialLoadDoneRef.current) return;

    const id = assignmentId as string;
    let cancelled = false;

    async function refreshInBackground() {
      const { row, error: fetchError } = await fetchAssignmentForWatch(id, userId!);
      if (cancelled) return;
      if (fetchError || !row) return;

      setAssignment(row);

      const needNormalize =
        row.progress_percent == null ||
        row.last_position == null ||
        row.is_completed == null;

      if (needNormalize) {
        fetch("/api/watch-ensure-progress", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ assignmentId: id }),
        }).catch(() => {});
      }
    }

    refreshInBackground();
    return () => {
      cancelled = true;
    };
  }, [accessToken, assignmentId, userId]);

  useEffect(() => {
    if (!userId || !supabase) {
      setAllAssignments([]);
      return;
    }
    let cancelled = false;

    void fetchStudentAssignmentsList(supabase, userId).then(({ data }) => {
      if (cancelled) return;
      const list = (data ?? []) as StudentAssignmentRow[];
      setAllAssignments(list.filter((a) => a.is_visible !== false));
    });

    return () => {
      cancelled = true;
    };
  }, [userId, assignmentId]);

  const visibleAssignments = useMemo(() => allAssignments, [allAssignments]);

  const currentListRow = useMemo(
    () => visibleAssignments.find((a) => a.id === assignmentId) ?? null,
    [visibleAssignments, assignmentId]
  );

  const sequenceRows = useMemo(() => {
    if (!currentListRow) return [];
    const scope = filterAssignmentsInSameListScope(visibleAssignments, currentListRow);
    return sortWatchLectureRows(scope);
  }, [visibleAssignments, currentListRow]);

  const nextAssignment = useMemo(() => {
    const id = assignment?.id;
    if (!id) return null;
    return getNextAssignmentInWatchSequence(id, sequenceRows);
  }, [assignment?.id, sequenceRows]);

  const nextWatchHref = useMemo(() => {
    if (!nextAssignment?.id) return null;
    return `/watch/${encodeURIComponent(nextAssignment.id)}`;
  }, [nextAssignment]);

  if (!mounted) return null;

  if (loading || !playContext || !assignment?.videos) {
    if (error) {
      return (
        <div className="watch-state-screen">
          <p className="text-red-600 dark:text-red-400">{error}</p>
          <Link href="/student" className="p-back-float mt-4">
            ← 학생 홈으로
          </Link>
        </div>
      );
    }
    return (
      <div className="watch-state-screen">
        <LoadingSpinner />
        <p className="watch-state-msg">불러오는 중...</p>
      </div>
    );
  }

  const video = assignment.videos;
  const progressPercent = assignment.progress_percent ?? 0;
  const complete = currentListRow
    ? isAssignmentEffectivelyComplete(currentListRow)
    : isAssignmentEffectivelyComplete({ is_completed: assignment.is_completed });

  if (video.deleted_at) {
    return (
      <div className="watch-state-screen">
        <p className="watch-state-body">이 영상은 더 이상 시청할 수 없습니다.</p>
        <Link href="/student" className="p-back-float mt-4">
          목록으로 돌아가기
        </Link>
      </div>
    );
  }

  return (
    <div className="watch-page-landscape flex min-h-[100dvh] flex-col px-4 py-4">
      <div className="watch-poster-page w-full flex-1">
        <div className="watch-top-nav">
          <Link href="/student" className="watch-back-float" aria-label="학생 홈으로">
            ← 홈
          </Link>
        </div>
        <div className="watch-poster-hero">
          <main className="watch-main watch-poster-player panel lift w-full overflow-hidden">
            <div className="watch-video-inner">
              <div className="watch-video-wrap w-full">
                <YoutubePlayer
                videoId={video.video_id}
                assignmentId={playContext.assignmentId}
                initialPosition={playContext.startPosition}
                initialWatchedIntervals={playContext.watchedIntervals}
                initialProgressPercent={playContext.progressPercent}
                preventSkip={playContext.preventSkip}
                onFirstProgress={handleRecordStartedAt}
                nextWatchHref={nextWatchHref}
                isEffectivelyComplete={complete}
                />
              </div>
            </div>
          </main>
        </div>

        <WatchPageBody
          currentAssignmentId={assignment.id}
          videoTitle={video.title}
          durationSec={video.duration_sec}
          progressPercent={progressPercent}
          preventSkip={playContext.preventSkip}
          currentListRow={currentListRow}
          visibleAssignments={visibleAssignments}
          sequenceRows={sequenceRows}
          nextAssignment={nextAssignment}
        />
      </div>

      {startedAtToast && (
        <div
          className="fixed bottom-6 left-4 right-4 z-30 rounded-lg bg-red-600 px-4 py-3 text-center text-sm font-medium text-white shadow-lg sm:left-1/2 sm:right-auto sm:w-auto sm:max-w-md sm:-translate-x-1/2"
          role="alert"
        >
          {startedAtToast}
        </div>
      )}
    </div>
  );
}
