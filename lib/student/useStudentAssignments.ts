"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  fetchStudentAssignmentsListFromNetwork,
  readStudentAssignmentsCache,
  STUDENT_ASSIGNMENTS_CACHE_TTL_MS,
} from "@/lib/studentAssignmentsCache";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

const FOCUS_REFETCH_MS = STUDENT_ASSIGNMENTS_CACHE_TTL_MS;

function filterVisible(list: unknown[]): StudentAssignmentRow[] {
  return (list as StudentAssignmentRow[]).filter((a) => a.is_visible !== false);
}

export function useStudentAssignments(userId: string | null | undefined) {
  const [assignments, setAssignments] = useState<StudentAssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const lastFetchAtRef = useRef(0);
  const userIdRef = useRef<string | null>(null);

  const applyList = useCallback((list: unknown[] | null) => {
    if (!list) return;
    setAssignments(filterVisible(list));
  }, []);

  const refreshFromNetwork = useCallback(
    async (opts?: { hadCachedData?: boolean }) => {
      if (!supabase || !userId) return;
      const hadCache =
        opts?.hadCachedData ?? (readStudentAssignmentsCache(userId)?.length ?? 0) > 0;

      const { data, error: fetchError } = await fetchStudentAssignmentsListFromNetwork(
        supabase,
        userId
      );

      if (fetchError) {
        if (hadCache) {
          setSyncWarning("목록을 새로 받지 못했어요. 잠시 후 자동으로 다시 시도해요.");
        } else {
          setError(fetchError.message);
        }
        setLoading(false);
        return;
      }
      if (data == null) {
        if (hadCache) {
          setSyncWarning("목록을 새로 받지 못했어요.");
        } else {
          setError("데이터를 불러오지 못했습니다.");
        }
        setLoading(false);
        return;
      }

      applyList(data);
      lastFetchAtRef.current = Date.now();
      setError(null);
      setSyncWarning(null);
      setLoading(false);
    },
    [userId, applyList]
  );

  const refreshBackground = useCallback(
    (force = false) => {
      if (!userId) return;
      if (
        !force &&
        lastFetchAtRef.current > 0 &&
        Date.now() - lastFetchAtRef.current < FOCUS_REFETCH_MS
      ) {
        return;
      }
      const hadCache = (readStudentAssignmentsCache(userId)?.length ?? 0) > 0;
      void refreshFromNetwork({ hadCachedData: hadCache });
    },
    [userId, refreshFromNetwork]
  );

  useEffect(() => {
    userIdRef.current = userId ?? null;
  }, [userId]);

  useEffect(() => {
    if (!supabase) {
      setError("Supabase가 설정되지 않았습니다.");
      setLoading(false);
      return;
    }
    if (!userId) {
      setAssignments([]);
      setLoading(true);
      return;
    }

    const uid = userId;
    setAssignments([]);
    setError(null);
    setSyncWarning(null);

    const cached = readStudentAssignmentsCache(uid);
    if (cached) {
      applyList(cached);
      setLoading(false);
      void refreshFromNetwork({ hadCachedData: true });
    } else {
      setAssignments([]);
      setLoading(true);
      void refreshFromNetwork({ hadCachedData: false });
    }

    const onFocus = () => {
      if (userIdRef.current !== uid) return;
      refreshBackground(true);
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (userIdRef.current !== uid) return;
      if (e.persisted) refreshBackground(true);
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [userId, applyList, refreshFromNetwork, refreshBackground]);

  return {
    assignments,
    loading,
    error,
    syncWarning,
    hasAssignments: assignments.length > 0,
    reload: () => refreshBackground(true),
  };
}