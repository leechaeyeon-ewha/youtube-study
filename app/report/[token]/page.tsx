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
      <div className="report-page-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="report-page-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (!data.allowed) {
    return <ParentReportDenied />;
  }

  return (
    <div className="report-page-shell">
      <ParentReportView data={data} />
    </div>
  );
}