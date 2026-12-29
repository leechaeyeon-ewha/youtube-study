"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PrefetchLink from "@/components/PrefetchLink";
import { warmStudentAssignmentsList } from "@/lib/pageWarmup";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import {
  buildPlaylistCards,
  getPlaylistTitleForAssignment,
  matchesVideoTitleSearch,
  normalizeSearchText,
  type StudentAssignmentRow,
} from "@/lib/student/assignmentModel";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";
import ListSortDropdown from "@/components/ListSortDropdown";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";
import { sortArray, sortStudentPlaylistCards, type ListSortOption } from "@/lib/listSort";
import LoadingSpinner from "@/components/LoadingSpinner";

const VIDEO_SEARCH_DEBOUNCE_MS = 300;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

type PlaylistFilter = "doing" | "done";

export default function StudentPlaylistsPage() {
  const { userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const { assignments, loading, error } = useStudentAssignments(userId);
  const [playlistListSort, setPlaylistListSort] = useState<ListSortOption>("date-desc");
  const [videoSearchQuery, setVideoSearchQuery] = useState("");
  const [plFilter, setPlFilter] = useState<PlaylistFilter>("doing");
  const debouncedVideoSearchQuery = useDebouncedValue(videoSearchQuery, VIDEO_SEARCH_DEBOUNCE_MS);
  const isVideoSearchActive = normalizeSearchText(debouncedVideoSearchQuery).length > 0;

  const isComplete = (a: StudentAssignmentRow) => isAssignmentEffectivelyComplete(a);

  const playlists = useMemo(() => buildPlaylistCards(assignments, isComplete), [assignments]);

  const sortedPlaylists = useMemo(() => {
    const sorted = sortStudentPlaylistCards(playlists, playlistListSort);
    sorted.sort((a, b) => {
      if (a.hasPriority !== b.hasPriority) return a.hasPriority ? -1 : 1;
      return 0;
    });
    return sorted;
  }, [playlists, playlistListSort]);

  const filteredPlaylists = useMemo(() => {
    return sortedPlaylists.filter((p) => {
      const allDone = p.videoCount > 0 && p.completedCount >= p.videoCount;
      return plFilter === "done" ? allDone : !allDone;
    });
  }, [sortedPlaylists, plFilter]);

  const doingCount = useMemo(
    () =>
      sortedPlaylists.filter((p) => !(p.videoCount > 0 && p.completedCount >= p.videoCount)).length,
    [sortedPlaylists]
  );
  const doneCount = sortedPlaylists.length - doingCount;

  const videoSearchResults = useMemo(() => {
    if (!isVideoSearchActive) return [];
    const matched = assignments.filter((a) => {
      const title = a.videos?.title;
      if (!title) return false;
      return matchesVideoTitleSearch(title, debouncedVideoSearchQuery);
    });
    return sortArray(matched, playlistListSort, (a) => a.videos?.title ?? "", (a) => a.created_at);
  }, [assignments, debouncedVideoSearchQuery, isVideoSearchActive, playlistListSort]);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="student-route-page">
      <div className="panel lift mb-4 bg-[var(--brand-tint)] p-4">
        <h1 className="page-title text-xl">내 재생목록</h1>
        <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
          카드를 누르면 그 재생목록의 영상을 볼 수 있어요.
        </p>
      </div>

      <StudentAssignmentsGate loading={loading} error={error}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={videoSearchQuery}
            onChange={(e) => setVideoSearchQuery(e.target.value)}
            placeholder="영상 제목 검색..."
            aria-label="영상 제목 검색"
            className="control sm min-w-[140px] flex-1 basis-full"
          />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVideoSearchActive ? "검색 결과" : "정렬"}
            </span>
            <ListSortDropdown id="student-playlist-list-sort" value={playlistListSort} onChange={setPlaylistListSort} />
          </div>
        </div>

        {!isVideoSearchActive && sortedPlaylists.length > 0 ? (
          <div className="seg two mb-4" role="group" aria-label="재생목록 보기">
            <button type="button" aria-pressed={plFilter === "doing"} onClick={() => setPlFilter("doing")}>
              진행 중 {doingCount > 0 ? doingCount : ""}
            </button>
            <button type="button" aria-pressed={plFilter === "done"} onClick={() => setPlFilter("done")}>
              다 본 것 {doneCount > 0 ? doneCount : ""}
            </button>
          </div>
        ) : null}

        {assignments.length === 0 ? (
          <div className="panel p-10 text-center">
            <p className="text-slate-500 dark:text-slate-400">아직 할당된 영상이 없습니다.</p>
          </div>
        ) : isVideoSearchActive ? (
          videoSearchResults.length === 0 ? (
            <div className="panel p-10 text-center">
              <p className="text-slate-500 dark:text-slate-400">
                &quot;{videoSearchQuery.trim()}&quot;에 해당하는 영상이 없습니다.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {videoSearchResults.map((a) => {
                const v = a.videos;
                if (!v) return null;
                const playlistTitle = getPlaylistTitleForAssignment(a);
                return (
                  <li key={a.id}>
                    <Link
                      href={`/watch/${encodeURIComponent(a.id)}`}
                      className="panel flex flex-wrap items-center gap-2 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words font-medium text-slate-900 dark:text-white">{v.title}</h2>
                        <p className="mt-1 text-xs text-[var(--brand-text)]">재생목록 · {playlistTitle}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {a.is_priority ? (
                            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                              우선 학습
                            </span>
                          ) : null}
                          {a.is_weekly_assignment ? (
                            <span className="chip ok dot">
                              주간 과제
                            </span>
                          ) : null}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {isComplete(a)
                              ? "시청 완료"
                              : `진도 ${(a.progress_percent ?? 0).toFixed(0)}%`}
                          </span>
                        </div>
                      </div>
                      <AssignmentCompletionBadge row={a} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )
        ) : filteredPlaylists.length === 0 ? (
          <div className="panel p-10 text-center">
            <p className="text-slate-500 dark:text-slate-400">
              {plFilter === "done" ? "다 본 재생목록이 없어요." : "진행 중인 재생목록이 없어요."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredPlaylists.map((playlist) => {
              const pct =
                playlist.videoCount > 0
                  ? Math.round((playlist.completedCount / playlist.videoCount) * 100)
                  : 0;
              const allDone =
                playlist.videoCount > 0 && playlist.completedCount >= playlist.videoCount;
              return (
                <PrefetchLink
                  key={playlist.id}
                  href={`/student/playlist/${encodeURIComponent(playlist.id)}`}
                  warmUp={warmStudentAssignmentsList}
                  className="panel flex flex-col gap-2 p-4 lift"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-slate-900 dark:text-white line-clamp-2">{playlist.title}</h2>
                    {playlist.hasPriority ? <span className="chip warn dot shrink-0">우선</span> : null}
                    {allDone ? <span className="chip ok dot shrink-0">완료</span> : null}
                  </div>
                  {playlist.videoCount > 0 ? (
                    <>
                      <span className="meter">
                        <i style={{ width: `${pct}%` }} />
                      </span>
                      <p className="text-sm font-semibold text-muted">
                        {playlist.completedCount} / {playlist.videoCount}강
                      </p>
                    </>
                  ) : null}
                </PrefetchLink>
              );
            })}
          </div>
        )}
      </StudentAssignmentsGate>
    </div>
  );
}