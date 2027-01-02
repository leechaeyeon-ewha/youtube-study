"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import {
  buildPlaylistCards,
  getPlaylistTitleForAssignment,
  matchesVideoTitleSearch,
  normalizeSearchText,
  pickPlaylistContinueAssignment,
  type StudentAssignmentRow,
} from "@/lib/student/assignmentModel";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";
import ListSortDropdown from "@/components/ListSortDropdown";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";
import StudentPlaylistCard from "@/components/student/StudentPlaylistCard";
import { buildPlaylistCoverColorMap, getPlaylistCoverColorClass } from "@/lib/student/studentCover";
import { sortArray, sortStudentPlaylistCards, type ListSortOption } from "@/lib/listSort";
import LoadingSpinner from "@/components/LoadingSpinner";
import StudentTabScreen from "@/components/student/StudentTabScreen";
import { StudentTabHeroTitle } from "@/components/student/StudentTabHero";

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
  const { assignments, loading, error, syncWarning } = useStudentAssignments(userId);
  const [playlistListSort, setPlaylistListSort] = useState<ListSortOption>("date-desc");
  const [videoSearchQuery, setVideoSearchQuery] = useState("");
  const [plFilter, setPlFilter] = useState<PlaylistFilter>("doing");
  const debouncedVideoSearchQuery = useDebouncedValue(videoSearchQuery, VIDEO_SEARCH_DEBOUNCE_MS);
  const isVideoSearchActive = normalizeSearchText(debouncedVideoSearchQuery).length > 0;

  const isComplete = (a: StudentAssignmentRow) => isAssignmentEffectivelyComplete(a);

  const playlists = useMemo(() => buildPlaylistCards(assignments, isComplete), [assignments, isComplete]);

  const playlistCoverColors = useMemo(() => buildPlaylistCoverColorMap(playlists), [playlists]);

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
    <StudentTabScreen hero={<StudentTabHeroTitle title="내 재생목록" />}>
        <StudentAssignmentsGate
          loading={loading}
          error={error}
          syncWarning={syncWarning}
          showContentWhileSyncing={assignments.length > 0}
        >
          {!isVideoSearchActive && sortedPlaylists.length > 0 ? (
            <div className="seg full pl-seg" role="group" aria-label="재생목록 보기">
              <button type="button" aria-pressed={plFilter === "doing"} onClick={() => setPlFilter("doing")}>
                진행 중{doingCount > 0 ? ` ${doingCount}` : ""}
              </button>
              <button type="button" aria-pressed={plFilter === "done"} onClick={() => setPlFilter("done")}>
                다 본 것 {doneCount}
              </button>
            </div>
          ) : null}

          <div className="pl-tools">
            <input
              type="search"
              value={videoSearchQuery}
              onChange={(e) => setVideoSearchQuery(e.target.value)}
              placeholder="영상 제목 검색..."
              aria-label="영상 제목 검색"
              className="control sm pl-search-input"
            />
            <div className="pl-tools-sort">
              <span className="pl-tools-label">{isVideoSearchActive ? "검색 결과" : "정렬"}</span>
              <ListSortDropdown
                id="student-playlist-list-sort"
                value={playlistListSort}
                onChange={setPlaylistListSort}
              />
            </div>
          </div>

          {assignments.length === 0 ? (
            <div className="panel p-10 text-center">
              <p className="staff-panel-empty">아직 할당된 영상이 없습니다.</p>
            </div>
          ) : isVideoSearchActive ? (
            videoSearchResults.length === 0 ? (
              <div className="panel p-10 text-center">
                <p className="staff-panel-empty">
                  &quot;{videoSearchQuery.trim()}&quot;에 해당하는 영상이 없습니다.
                </p>
              </div>
            ) : (
              <ul className="stu-pl-list">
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
                          <h2 className="stu-pl-title stu-pl-title-plain">{v.title}</h2>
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
                            <span className="text-xs text-muted">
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
              <p className="staff-panel-empty">
                {plFilter === "done" ? "다 본 재생목록이 없어요." : "진행 중인 재생목록이 없어요."}
              </p>
            </div>
          ) : (
            <ul className="stu-pl-list">
              {filteredPlaylists.map((playlist) => {
                const allDone =
                  playlist.videoCount > 0 && playlist.completedCount >= playlist.videoCount;
                const continueAssignment = allDone
                  ? null
                  : pickPlaylistContinueAssignment(playlist.id, assignments, isComplete);
                return (
                  <li key={playlist.id}>
                    <StudentPlaylistCard
                      playlist={playlist}
                      colorClass={getPlaylistCoverColorClass(playlistCoverColors, playlist.id)}
                      allDone={allDone}
                      continueAssignment={continueAssignment}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </StudentAssignmentsGate>
    </StudentTabScreen>
  );
}