"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth/useAuth";
import { getThumbnailUrl } from "@/lib/youtube";
import LoadingSpinner from "@/components/LoadingSpinner";
import ListSortDropdown from "@/components/ListSortDropdown";
import type { ListSortOption } from "@/lib/listSort";
import {
  sortStudentPlaylistVideosForList,
  STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT,
} from "@/lib/student/playlistVideoList";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";

const STANDALONE_PLAYLIST_ID = "standalone";
const STANDALONE_PLAYLIST_TITLE = "개별 보충 영상";

export default function StudentPlaylistPage() {
  const { userId } = useAuth();
  const params = useParams();
  const playlistId = (params?.id as string) ?? "";
  const [mounted, setMounted] = useState(false);
  const [videoListSort, setVideoListSort] = useState<ListSortOption>(
    STUDENT_PLAYLIST_VIDEO_LIST_SORT_DEFAULT
  );

  const { assignments: allAssignments, loading, error, syncWarning } = useStudentAssignments(userId);

  const assignments = useMemo(() => {
    if (!playlistId) return [];
    const isStandalone = playlistId === STANDALONE_PLAYLIST_ID;
    return allAssignments.filter((a) => {
      const v = a.videos;
      if (!v) return false;
      const cid = v.course_id ?? null;
      if (isStandalone) return cid === null;
      return cid === playlistId;
    });
  }, [allAssignments, playlistId]);

  const title = useMemo(() => {
    const isStandalone = playlistId === STANDALONE_PLAYLIST_ID;
    if (assignments.length > 0) {
      const first = assignments[0]?.videos;
      if (first?.courses && !Array.isArray(first.courses)) {
        return (first.courses as { title: string }).title;
      }
      if (isStandalone) return STANDALONE_PLAYLIST_TITLE;
      return "재생목록";
    }
    return isStandalone ? STANDALONE_PLAYLIST_TITLE : "재생목록";
  }, [assignments, playlistId]);

  const sortedAssignments = useMemo(
    () => sortStudentPlaylistVideosForList(assignments, videoListSort),
    [assignments, videoListSort]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center py-16">
        <LoadingSpinner />
      </div>
    );
  }

  if (!playlistId) {
    return (
      <div className="student-route-page py-8">
        <p className="text-red-600 dark:text-red-400">잘못된 경로입니다.</p>
        <Link href="/student" className="mt-4 inline-block font-semibold text-[var(--brand-text)] hover:underline">
          ← 학생 홈으로
        </Link>
      </div>
    );
  }

  const hasList = assignments.length > 0;

  return (
    <div className="student-route-page">
      <StudentAssignmentsGate
        loading={loading}
        error={error}
        syncWarning={syncWarning}
        showContentWhileSyncing={hasList}
      >
        <header className="mb-6">
          <Link href="/student/playlists" className="stu-link-back">
            <span aria-hidden>←</span> 재생목록으로 돌아가기
          </Link>
          <h1 className="page-title text-2xl">{title}</h1>
          <p className="mt-1 text-sm font-semibold text-muted">
            영상 {assignments.length}개 · 클릭하면 시청 페이지로 이동합니다.
          </p>
          {assignments.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <span className="staff-assign-toolbar-label">재생목록 내 영상</span>
              <ListSortDropdown
                id="student-playlist-video-sort"
                value={videoListSort}
                onChange={setVideoListSort}
                studentLectureSort
              />
            </div>
          ) : null}
        </header>

        {!loading && assignments.length === 0 ? (
          <div className="panel p-12 text-center">
            <p className="staff-panel-empty">이 재생목록에 할당된 영상이 없습니다.</p>
            <Link
              href="/student/playlists"
              className="mt-4 inline-block font-semibold text-[var(--brand-text)] hover:underline"
            >
              재생목록으로
            </Link>
          </div>
        ) : (
          <ul className="stu-video-list" role="list">
            {sortedAssignments.map((a, index) => {
              const video = a.videos;
              if (!video) return null;
              return (
                <li key={a.id}>
                  <Link href={`/watch/${a.id}`} className="panel lift stu-video-row">
                    <span className="stu-video-row-idx">{index + 1}</span>
                    <div className="stu-thumb-sm">
                      <img src={getThumbnailUrl(video.video_id)} alt="" loading="lazy" />
                    </div>
                    <div className="stu-video-row-body">
                      <h2 className="stu-list-title">{video.title}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {a.is_weekly_assignment ? (
                          <span className="chip ok dot">주간 과제</span>
                        ) : null}
                        <span className="text-xs text-muted sm:text-sm">
                          {isAssignmentEffectivelyComplete(a)
                            ? "시청 완료"
                            : `진도 ${(a.progress_percent ?? 0).toFixed(0)}%`}
                        </span>
                      </div>
                    </div>
                    <div className="stu-video-row-side">
                      <AssignmentCompletionBadge row={a} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </StudentAssignmentsGate>
    </div>
  );
}