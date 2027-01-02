"use client";

import { useAuth } from "@/lib/auth/useAuth";
import LoadingSpinner from "@/components/LoadingSpinner";

export default function ParentHomePage() {
  const { isReady, signOut } = useAuth();

  if (!isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-zinc-950">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-4 dark:bg-zinc-950">
      <p className="text-center text-lg text-slate-700 dark:text-slate-200">준비 중이에요</p>
      <button
        type="button"
        className="rounded-lg bg-slate-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
        onClick={() => {
          void signOut();
        }}
      >
        로그아웃
      </button>
    </div>
  );
}