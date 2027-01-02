"use client";

import LoadingSpinner from "@/components/LoadingSpinner";

export function StudentAssignmentsGate({
  loading,
  error,
  syncWarning,
  showContentWhileSyncing = false,
  children,
}: {
  loading: boolean;
  error: string | null;
  syncWarning?: string | null;
  /** 저장 목록을 이미 보여 줄 때 true — 로딩 스피너 숨김 */
  showContentWhileSyncing?: boolean;
  children: React.ReactNode;
}) {
  const blockOnLoading = loading && !showContentWhileSyncing;

  if (blockOnLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center py-16">
        <LoadingSpinner />
      </div>
    );
  }
  if (error && !showContentWhileSyncing) {
    return (
      <p className="py-12 text-center text-red-600 dark:text-red-400" role="alert">
        {error}
      </p>
    );
  }
  return (
    <>
      {syncWarning ? (
        <p className="stu-sync-warn" role="status">
          {syncWarning}
        </p>
      ) : null}
      {error && showContentWhileSyncing ? (
        <p className="stu-sync-warn stu-sync-warn--error" role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </>
  );
}