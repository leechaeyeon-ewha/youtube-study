"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PrefetchLink from "@/components/PrefetchLink";
import { warmStudentAssignmentsList } from "@/lib/pageWarmup";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { buildPlaylistCards } from "@/lib/student/assignmentModel";
import { buildWeeklyStampTasks } from "@/lib/student/stampCard";
import { missionCtaLabel, pickTodayMission } from "@/lib/student/todayMission";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";
import StampCardPanel from "@/components/student/StampCardPanel";
import LoadingSpinner from "@/components/LoadingSpinner";
import { sortStudentPlaylistCards, type ListSortOption } from "@/lib/listSort";

function formatKstDateLine(now = new Date()): string {
  return now.toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

function avatarInitial(name: string | null): string {
  const t = (name ?? "학").trim();
  return t.slice(0, 1);
}

export default function StudentHomePage() {
  const { userId, profile } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const { assignments, loading, error } = useStudentAssignments(userId, { alwaysFresh: true });

  const fullName = profile?.full_name ?? "학생";
  const isComplete = useMemo(() => (a: (typeof assignments)[0]) => isAssignmentEffectivelyComplete(a), []);

  const weeklyTasks = useMemo(
    () => buildWeeklyStampTasks(assignments.filter((a) => a.is_weekly_assignment)),
    [assignments]
  );

  const mission = useMemo(() => pickTodayMission(assignments), [assignments]);

  const playlistPreview = useMemo(() => {
    const cards = buildPlaylistCards(assignments, isComplete);
    return sortStudentPlaylistCards(cards, "date-desc" as ListSortOption).slice(0, 6);
  }, [assignments, isComplete]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (profile?.role === "admin") {
      router.replace("/admin");
    }
  }, [profile, router]);

  if (!mounted) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="home3 pb-4">
      <div className="st-top">
        <div>
          <small>{formatKstDateLine()}</small>
          <h3>
            {fullName}님,
            <br />
            오늘도 한 강 해볼까요?
          </h3>
        </div>
        <span className="av" aria-hidden>
          {avatarInitial(fullName)}
        </span>
      </div>

      <StudentAssignmentsGate loading={loading} error={error}>
        {weeklyTasks.length > 0 ? <StampCardPanel tasks={weeklyTasks} /> : null}

        {mission && mission.videos ? (
          <>
            <div className="panel lift mission">
              {mission.is_priority ? (
                <span className="chip warn dot w-fit">우선 학습</span>
              ) : mission.is_weekly_assignment ? (
                <span className="chip ok dot w-fit">이번 주 과제</span>
              ) : null}
              <b className="text-base font-bold leading-snug">{mission.videos.title}</b>
              <p className="text-sm font-semibold text-[var(--muted)]">
                진도 {(mission.progress_percent ?? 0).toFixed(0)}%
              </p>
              <Link href={`/watch/${encodeURIComponent(mission.id)}`} className="btn primary">
                {missionCtaLabel(mission)}
              </Link>
            </div>
            <div className="home3 mission-fixed">
              <Link href={`/watch/${encodeURIComponent(mission.id)}`} className="btn primary full">
                {missionCtaLabel(mission)}
              </Link>
            </div>
          </>
        ) : null}

        {assignments.length === 0 ? (
          <div className="panel p-10 text-center">
            <p className="text-slate-500 dark:text-slate-400">아직 할당된 영상이 없습니다. 관리자에게 문의하세요.</p>
          </div>
        ) : playlistPreview.length > 0 ? (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">내 재생목록</h4>
              <Link
                href="/student/playlists"
                className="text-xs font-bold text-[var(--brand-text)] underline underline-offset-2"
              >
                모두 보기
              </Link>
            </div>
            <div className="student-play-scroll">
              {playlistPreview.map((pl) => {
                const pct =
                  pl.videoCount > 0 ? Math.round((pl.completedCount / pl.videoCount) * 100) : 0;
                return (
                  <PrefetchLink
                    key={pl.id}
                    href={`/student/playlist/${encodeURIComponent(pl.id)}`}
                    warmUp={warmStudentAssignmentsList}
                    className="panel student-play-mini lift"
                  >
                    <b className="line-clamp-2">{pl.title}</b>
                    {pl.videoCount > 0 ? (
                      <>
                        <span className="meter">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <small>
                          {pl.completedCount} / {pl.videoCount}강
                        </small>
                      </>
                    ) : null}
                  </PrefetchLink>
                );
              })}
            </div>
          </section>
        ) : null}
      </StudentAssignmentsGate>

      <footer className="mt-8 text-center text-xs text-slate-400">
        © 영어는김현정 영어전문학원 | 영상학습 관리 시스템
      </footer>
    </div>
  );
}