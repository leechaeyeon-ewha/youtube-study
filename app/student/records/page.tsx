"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";
import StudentTabScreen from "@/components/student/StudentTabScreen";
import { StudentTabHeroLead } from "@/components/student/StudentTabHero";
import LoadingSpinner from "@/components/LoadingSpinner";
import {
  formatKstWeekRangeLine,
  formatRecentWatchDateLabel,
  isInCurrentKstWeek,
} from "@/lib/kstWeekRange";
import { missionProgressDisplayPercent } from "@/lib/student/todayMission";

export default function StudentRecordsPage() {
  const { userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const { assignments, loading, error, syncWarning } = useStudentAssignments(userId);

  const weekRange = formatKstWeekRangeLine();

  const watchedThisWeekCount = useMemo(() => {
    return assignments.filter((a) => {
      const at = a.last_watched_at;
      if (!at) return false;
      if ((a.progress_percent ?? 0) <= 0) return false;
      return isInCurrentKstWeek(at);
    }).length;
  }, [assignments]);

  const recent = useMemo(() => {
    const hasActivity = (a: (typeof assignments)[0]) =>
      (a.progress_percent ?? 0) > 0 || (a.last_watched_at != null && a.last_watched_at !== "");

    return assignments
      .filter(hasActivity)
      .sort((a, b) => (b.last_watched_at ?? "").localeCompare(a.last_watched_at ?? ""))
      .slice(0, 50);
  }, [assignments]);

  const heroTitle =
    watchedThisWeekCount > 0
      ? `이번 주에 영상 ${watchedThisWeekCount}개를 봤어요`
      : "이번 주에 본 영상이 아직 없어요";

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
    <StudentTabScreen
      hero={<StudentTabHeroLead small={weekRange} title={heroTitle} />}
    >
      <StudentAssignmentsGate
        loading={loading}
        error={error}
        syncWarning={syncWarning}
        showContentWhileSyncing={assignments.length > 0}
      >
        <section className="stu-rec-card" aria-labelledby="stu-rec-heading">
          <h2 id="stu-rec-heading" className="stu-rec-card-h">
            최근에 본 영상
          </h2>
          {recent.length === 0 ? (
            <p className="stu-rec-empty">아직 시청 기록이 없어요.</p>
          ) : (
            <ul className="stu-rec-rows" role="list">
              {recent.map((a) => {
                const v = a.videos;
                if (!v) return null;
                const done = isAssignmentEffectivelyComplete(a);
                const pct = missionProgressDisplayPercent(a);
                const dateLabel = a.last_watched_at
                  ? formatRecentWatchDateLabel(a.last_watched_at)
                  : done
                    ? "완료"
                    : "";
                return (
                  <li key={a.id}>
                    <Link href={`/watch/${encodeURIComponent(a.id)}`} className="stu-rec-row">
                      <span className="stu-rec-date">{dateLabel}</span>
                      <span className="stu-rec-title">{v.title}</span>
                      <span className="stu-rec-stat">
                        {done ? (
                          <span className="chip ok dot">완료</span>
                        ) : (
                          <span className="chip accent dot">{pct}%</span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </StudentAssignmentsGate>
    </StudentTabScreen>
  );
}