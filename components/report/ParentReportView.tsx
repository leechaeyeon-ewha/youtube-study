"use client";

import type { ReactNode } from "react";
import { AssignmentCompletionBadge } from "@/components/AssignmentCompletionDisplay";

export interface ParentReportData {
  allowed: boolean;
  studentName?: string;
  weeklyCompletion?: number;
  monthlyCompletion?: number;
  recentVideos?: {
    title: string;
    is_completed: boolean;
    progress_percent: number;
    last_watched_at: string | null;
    started_at?: string | null;
  }[];
  comment?: string;
}

function ReportRing({
  percent,
  title,
  subtitle,
}: {
  percent: number;
  title: string;
  subtitle: string;
}) {
  const r = 48;
  const c = 2 * Math.PI * r;
  const dash = (percent / 100) * c;
  return (
    <div className="rp-ring-wrap text-center">
      <svg width="116" height="116" viewBox="0 0 116 116" role="img" aria-label={`${title} ${percent}%`}>
        <circle cx="58" cy="58" r={r} fill="none" stroke="var(--track)" strokeWidth="11" />
        <circle
          cx="58"
          cy="58"
          r={r}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform="rotate(-90 58 58)"
        />
        <text x="58" y="58" textAnchor="middle" fontSize="26" fontWeight="800" fill="var(--fg)">
          {percent}%
        </text>
        <text x="58" y="76" textAnchor="middle" fontSize="11" className="rp-ring-label">
          {title}
        </text>
      </svg>
      <p className="mt-1 text-xs font-bold text-[var(--muted)]">{subtitle}</p>
    </div>
  );
}

function formatHistDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ko-KR", { month: "numeric", day: "numeric", timeZone: "Asia/Seoul" });
}

export default function ParentReportView({ data }: { data: ParentReportData }) {
  const week = data.weeklyCompletion ?? 0;
  const month = data.monthlyCompletion ?? 0;
  const recentVideos = data.recentVideos ?? [];
  const hasMonthly = typeof data.monthlyCompletion === "number";

  return (
    <div className="report-poster-page">
      <div className="rp-hero">
        <div className="rp-head">
          <img className="logo-img" src="/logo.png" alt="영어는 김현정 영어전문학원" />
          <span className="rp-tag">학부모 리포트</span>
        </div>
        <div className="rp-title">
          <h3>{data.studentName ?? "학생"} 학생</h3>
          <p>과제 이수율은 최근 7일·30일 시청 기준입니다</p>
        </div>
      </div>

      <section className={`panel lift rp-score${hasMonthly ? " has-monthly" : ""}`}>
        <ReportRing percent={week} title="과제 이수율" subtitle="최근 7일 기준" />
        {hasMonthly ? (
          <div className="rp-stats">
            <div>
              <span>이번 달 이수율</span>
              <b>{month}%</b>
            </div>
            <div>
              <span>집계 기준</span>
              <b>최근 30일</b>
            </div>
          </div>
        ) : null}
      </section>

      <section className="mb-3">
        <h2 className="rp-section-title">학습 이력</h2>
        <p className="rp-section-hint">최근 7일에 시청한 영상의 저장된 진도입니다.</p>
        {recentVideos.length === 0 ? (
          <div className="panel p-8 text-center text-sm font-semibold text-[var(--muted)]">
            최근 시청한 영상이 없습니다.
          </div>
        ) : (
          <ul className="hist" role="list">
            {recentVideos.map((v, i) => (
              <li key={`${v.title}-${i}`}>
                <span className="d">{formatHistDate(v.last_watched_at)}</span>
                <span className="min-w-0">
                  <span className="block font-semibold leading-snug">{v.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[var(--muted)]">
                      진도{" "}
                      {Number.isFinite(Number(v.progress_percent))
                        ? `${Number(v.progress_percent).toFixed(0)}%`
                        : "0%"}
                    </span>
                    <AssignmentCompletionBadge row={{ is_completed: !!v.is_completed, manual_completed_at: null }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.comment ? <section className="panel rp-guide text-[var(--fg)]">{data.comment}</section> : null}

      <p className="rp-foot">영어는 김현정 영어전문학원 · 학부모 전용 리포트</p>
    </div>
  );
}

export function ParentReportDenied({ footnote }: { footnote?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 dark:bg-zinc-950">
      <div className="panel w-full max-w-sm p-8 text-center">
        <p className="text-lg font-bold text-slate-800 dark:text-white">접근 권한이 없습니다.</p>
        <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
          링크가 만료되었거나 공유가 비활성화되었습니다.
        </p>
      </div>
      {footnote}
    </div>
  );
}