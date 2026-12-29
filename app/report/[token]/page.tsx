"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import LoadingSpinner from "@/components/LoadingSpinner";
import ParentReportView, {
  type ParentReportData,
  ParentReportDenied,
} from "@/components/report/ParentReportView";

export default function ReportPage() {
  const params = useParams();
  const token = params?.token as string | undefined;
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<ParentReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setData({ allowed: false });
      return;
    }
    fetch(`/api/report/${encodeURIComponent(token)}`)
      .then((res) => res.json())
      .then((json: ParentReportData) => {
        setData(json);
      })
      .catch(() => setData({ allowed: false }))
      .finally(() => setLoading(false));
  }, [token]);

  if (!mounted) return null;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-zinc-950">
        <LoadingSpinner />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-zinc-950">
        <LoadingSpinner />
      </div>
    );
  }

  if (!data.allowed) {
    return <ParentReportDenied />;
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 dark:bg-zinc-950">
      <ParentReportView data={data} />
    </div>
  );
}