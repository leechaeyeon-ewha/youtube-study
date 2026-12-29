"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/useAuth";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import { getPlaylistTitleForAssignment } from "@/lib/student/assignmentModel";
import { useStudentAssignments } from "@/lib/student/useStudentAssignments";
import { StudentAssignmentsGate } from "@/components/student/StudentAssignmentsGate";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";
import LoadingSpinner from "@/components/LoadingSpinner";

export default function StudentRecordsPage() {
  const { userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const { assignments, loading, error } = useStudentAssignments(userId);

  const recent = useMemo(() => {
    const hasActivity = (a: (typeof assignments)[0]) =>
      (a.progress_percent ?? 0) > 0 || (a.last_watched_at != null && a.last_watched_at !== "");

    return assignments
      .filter(hasActivity)
      .sort((a, b) => (b.last_watched_at ?? "").localeCompare(a.last_watched_at ?? ""))
      .slice(0, 50);
  }, [assignments]);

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
        <h1 className="page-title text-xl">내 기록</h1>
        <p className="mt-1 text-sm font-semibold text-[var(--muted)]">최근에 본 영상을 모았어요.</p>
      </div>

      <StudentAssignmentsGate loading={loading} error={error}>
        <section className="panel p-4">
          <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">최근 본 영상</h2>
          {recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              아직 시청 기록이 없어요.
            </p>
          ) : (
            <ul className="space-y-2" role="list">
              {recent.map((a) => {
                const v = a.videos;
                if (!v) return null;
                const playlistTitle = getPlaylistTitleForAssignment(a);
                return (
                  <li key={a.id}>
                    <Link
                      href={`/watch/${encodeURIComponent(a.id)}`}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-3 dark:border-zinc-700 dark:bg-zinc-800/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900 dark:text-white">{v.title}</p>
                        <p className="mt-0.5 text-xs text-[var(--brand-text)]">{playlistTitle}</p>
                      </div>
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        진도 {(a.progress_percent ?? 0).toFixed(1)}%
                      </span>
                      <AssignmentCompletionBadge row={a} />
                      <span className="w-full text-xs text-slate-500 dark:text-slate-400">
                        {a.last_watched_at
                          ? new Date(a.last_watched_at).toLocaleDateString("ko-KR", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : isAssignmentEffectivelyComplete(a)
                            ? "시청 완료"
                            : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </StudentAssignmentsGate>
    </div>
  );
}