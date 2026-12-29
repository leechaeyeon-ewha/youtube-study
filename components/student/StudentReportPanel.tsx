"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/useAuth";
import ParentReportView, { type ParentReportData } from "@/components/report/ParentReportView";

export default function StudentReportPanel() {
  const { accessToken } = useAuth();
  const [reportData, setReportData] = useState<ParentReportData | null>(null);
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
        const json = (await res.json()) as ParentReportData & { error?: string };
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
    <div ref={reportContentRef} id="report-content" className="scroll-mt-4">
      <ParentReportView data={reportData} />
      <p className="mt-4 text-center text-xs text-slate-400 dark:text-slate-500">
        같은 계정으로 보는 학부모 리포트 미리보기입니다.
      </p>
    </div>
  );
}