"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/useAuth";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";

interface ReportData {
  allowed: boolean;
  studentName?: string;
  weeklyCompletion?: number;
  monthlyCompletion?: number;
  recentVideos?: {
    title: string;
    is_completed: boolean;
    progress_percent: number;
    last_watched_at: string | null;
  }[];
  comment?: string;
}

function CircularProgress({ percent, label }: { percent: number; label: string }) {
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const stroke = (percent / 100) * circumference;
  return (
    <div className="flex flex-col items-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-slate-200 dark:text-zinc-700"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - stroke}
          className="text-[var(--brand-text)] transition-all duration-500"
        />
      </svg>
      <span className="mt-2 text-2xl font-bold text-slate-800 dark:text-white">{percent}%</span>
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
    </div>
  );
}

export default function StudentReportPanel() {
  const { accessToken } = useAuth();
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const reportContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReportLoading(true);
    setReportError(null);
    setReportData(null);
    if (!accessToken) {
      setReportError("로그인 세션이 없습니다.");
      setReportLoading(false);
      return;
    }
    fetch("/api/report/me", { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(async (res) => {
        const json = (await res.json()) as ReportData & { error?: string };
        if (!res.ok) {
          setReportError(json?.error ?? "리포트를 불러오지 못했습니다.");
          setReportData({ allowed: false });
          return;
        }
        setReportData(json);
        setReportError(null);
      })
      .catch(() => {
        setReportError("리포트를 불러오지 못했습니다.");
        setReportData(null);
      })
      .finally(() => setReportLoading(false));
  }, [accessToken]);

  useEffect(() => {
    if (reportData?.allowed && reportContentRef.current) {
      reportContentRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [reportData?.allowed]);

  if (reportLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent" />
      </div>
    );
  }

  if (reportError) {
    return (
      <div className="panel p-8 text-center">
        <p className="text-slate-600 dark:text-slate-400">{reportError}</p>
      </div>
    );
  }

  if (reportData && !reportData.allowed) {
    return (
      <div className="panel p-8 text-center">
        <p className="font-medium text-slate-800 dark:text-white">접근 권한이 없습니다.</p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">학생 계정으로만 리포트를 볼 수 있습니다.</p>
      </div>
    );
  }

  if (!reportData?.allowed) return null;

  return (
    <div ref={reportContentRef} id="report-content" className="scroll-mt-4 space-y-6">
      <section className="panel p-6">
        <h2 className="mb-2 text-center text-sm font-medium text-slate-500 dark:text-slate-400">과제 이수율</h2>
        <p className="mb-6 text-center text-xs text-slate-400 dark:text-slate-500">
          최근 7일/30일 내 시청한 영상 중 완료한 비율입니다.
        </p>
        <div className="flex justify-center gap-12 sm:gap-16">
          <CircularProgress percent={reportData.weeklyCompletion ?? 0} label="이번 주 (최근 7일)" />
          <CircularProgress percent={reportData.monthlyCompletion ?? 0} label="이번 달 (최근 30일)" />
        </div>
      </section>

      <section className="panel min-h-[160px] p-6" aria-labelledby="report-learning-history-heading">
        <h2 id="report-learning-history-heading" className="mb-1 text-base font-semibold text-slate-800 dark:text-white">
          학습 이력 (최근 7일)
        </h2>
        <p className="mb-4 text-xs text-slate-400 dark:text-slate-500">
          온라인 학습관에서 시청한 영상만 진도가 기록됩니다. 각 영상의 저장된 진도 %를 표시합니다.
        </p>
        {(reportData.recentVideos ?? []).length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">최근 시청한 영상이 없습니다.</p>
        ) : (
          <ul className="space-y-3" role="list">
            {(reportData.recentVideos ?? []).map((v, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3 dark:border-zinc-700 dark:bg-zinc-800/50"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-white">
                  {v.title}
                </span>
                <span className="shrink-0 text-sm font-medium text-slate-700 dark:text-slate-300">
                  진도 {typeof v.progress_percent === "number" ? v.progress_percent.toFixed(1) : "0"}%
                </span>
                <AssignmentCompletionBadge row={{ is_completed: !!v.is_completed, manual_completed_at: null }} />
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {v.last_watched_at
                    ? new Date(v.last_watched_at).toLocaleDateString("ko-KR", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "-"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {reportData.comment ? (
        <section className="panel p-6">
          <h2 className="mb-2 text-sm font-medium text-slate-500 dark:text-slate-400">자동 코멘트</h2>
          <p
            className={`text-lg font-medium ${
              (reportData.weeklyCompletion ?? 0) >= 80 || (reportData.monthlyCompletion ?? 0) >= 80
                ? "text-green-600 dark:text-green-400"
                : "text-amber-600 dark:text-amber-400"
            }`}
          >
            {reportData.comment}
          </p>
        </section>
      ) : null}

      <p className="text-center text-xs text-slate-400 dark:text-slate-500">
        영어는 김현정 영어전문학원 · 학부모 전용 리포트 (같은 계정으로 보기)
      </p>
    </div>
  );
}