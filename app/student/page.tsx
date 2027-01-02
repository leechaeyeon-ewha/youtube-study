"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PrefetchLink from "@/components/PrefetchLink";
import { warmStudentAssignmentsList } from "@/lib/pageWarmup";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { buildPlaylistCards, STANDALONE_PLAYLIST_ID } from "@/lib/student/assignmentModel";
import StudentCover from "@/components/student/StudentCover";
import {
  buildPlaylistCoverColorMap,
  coverShortTitle,
  formatPlaybackClock,
  formatVideoDurationMinutes,
  getPlaylistCoverColorClass,
} from "@/lib/student/studentCover";
import {
  missionChipLabel,
  missionResumePositionSec,
  videoDurationSec,
} from "@/lib/student/missionDisplay";
import { buildWeeklyStampTasks } from "@/lib/student/stampCard";
import {
  missionCtaLabel,
  missionProgressDisplayPercent,
  pickTodayMission,
} from "@/lib/student/todayMission";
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

  const allPlaylistCards = useMemo(
    () => buildPlaylistCards(assignments, isComplete),
    [assignments, isComplete]
  );

  const playlistCoverColors = useMemo(
    () => buildPlaylistCoverColorMap(allPlaylistCards),
    [allPlaylistCards]
  );

  const playlistPreview = useMemo(() => {
    return sortStudentPlaylistCards(allPlaylistCards, "date-desc" as ListSortOption).slice(0, 6);
  }, [allPlaylistCards]);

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

        {mission && mission.videos ? (() => {
          const v = mission.videos;
          const missionPct = missionProgressDisplayPercent(mission);
          const resumeSec = missionResumePositionSec(mission);
          const durationSec = videoDurationSec(v);
          const playlistKey = v.course_id ?? STANDALONE_PLAYLIST_ID;
          const showResumeRow = missionPct > 0;
          return (
            <div className="stu-home-mission">
              <span className="chip accent dot stu-mission-chip">{missionChipLabel(mission)}</span>
              <div className="stu-mission-row">
                <StudentCover
                  colorClass={getPlaylistCoverColorClass(playlistCoverColors, playlistKey)}
                  showPlay
                  titlePlacement="hidden"
                  className="stu-mission-cover stu-cover-play-only"
                />
                <div className="stu-mission-meta min-w-0">
                  <b className="stu-clamp-2">{v.title}</b>
                  {durationSec != null ? (
                    <span className="stu-mission-duration">
                      {formatVideoDurationMinutes(durationSec)}
                    </span>
                  ) : null}
                  {showResumeRow ? (
                    <div className="stu-mission-time">
                      <span>{missionPct}% 봤어요</span>
                      <span>{formatPlaybackClock(resumeSec)}부터</span>
                    </div>
                  ) : null}
                  <span className="meter accent stu-mission-meter">
                    <i style={{ width: `${missionPct}%` }} />
                  </span>
                </div>
              </div>
              <Link
                href={`/watch/${encodeURIComponent(mission.id)}`}
                className="btn accent lg btn-full stu-mission-cta"
              >
                {missionCtaLabel(mission)}
              </Link>
            </div>
          );
        })() : null}

        {assignments.length === 0 ? (
          <div className="panel p-10 text-center">
            <p className="staff-panel-empty">아직 할당된 영상이 없습니다. 관리자에게 문의하세요.</p>
          </div>
        ) : playlistPreview.length > 0 ? (
          <section className="student-play-section">
            <div className="stu-sec-h">
              <h4>내 재생목록</h4>
              <Link href="/student/playlists">모두 보기</Link>
            </div>
            <div className="stu-hscroll">
              {playlistPreview.map((pl) => {
                const pct =
                  pl.videoCount > 0 ? Math.round((pl.completedCount / pl.videoCount) * 100) : 0;
                return (
                  <PrefetchLink
                    key={pl.id}
                    href={`/student/playlist/${encodeURIComponent(pl.id)}`}
                    warmUp={warmStudentAssignmentsList}
                    className="stu-play-mini"
                  >
                    <StudentCover
                      colorClass={getPlaylistCoverColorClass(playlistCoverColors, pl.id)}
                      shortTitle={coverShortTitle(pl.title, 12)}
                      titlePlacement="bottom-left"
                      className="stu-mini-cover"
                    />
                    <b className="stu-clamp-2">{pl.title}</b>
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

      <footer className="stu-foot-note">
        © 영어는김현정 영어전문학원 | 영상학습 관리 시스템
      </footer>
    </div>
  );
}