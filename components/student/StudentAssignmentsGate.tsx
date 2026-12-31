"use client";

import LoadingSpinner from "@/components/LoadingSpinner";

export function StudentAssignmentsGate({
  loading,
  error,
  children,
}: {
  loading: boolean;
  error: string | null;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center py-16">
        <LoadingSpinner />
      </div>
    );
  }
  if (error) {
    return (
      <p className="py-12 text-center text-red-600 dark:text-red-400" role="alert">
        {error}
      </p>
    );
  }
  return <>{children}</>;
}