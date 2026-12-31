"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  fetchStudentAssignmentsList,
  STUDENT_ASSIGNMENTS_CACHE_TTL_MS,
} from "@/lib/studentAssignmentsCache";
import type { StudentAssignmentRow } from "@/lib/student/assignmentModel";

const FOCUS_REFETCH_MS = STUDENT_ASSIGNMENTS_CACHE_TTL_MS;

export interface UseStudentAssignmentsOptions {
  /** 홈 도장 카드: 마운트·복귀 시 캐시 무시하고 최신 조회 */
  alwaysFresh?: boolean;
}

export function useStudentAssignments(userId: string | null | undefined, options?: UseStudentAssignmentsOptions) {
  const alwaysFresh = options?.alwaysFresh === true;
  const [assignments, setAssignments] = useState<StudentAssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastFetchAtRef = useRef(0);

  const load = useCallback(
    async (force: boolean) => {
      if (!supabase || !userId) return;

      if (
        !force &&
        !alwaysFresh &&
        lastFetchAtRef.current > 0 &&
        Date.now() - lastFetchAtRef.current < FOCUS_REFETCH_MS
      ) {
        return;
      }

      const { data, error: fetchError } = await fetchStudentAssignmentsList(supabase, userId, {
        force: force || alwaysFresh,
      });

      if (fetchError) {
        setError(fetchError.message);
        setLoading(false);
        return;
      }
      if (data == null) {
        setError("데이터를 불러오지 못했습니다.");
        setLoading(false);
        return;
      }

      const list = (data ?? []) as StudentAssignmentRow[];
      setAssignments(list.filter((a) => a.is_visible !== false));
      lastFetchAtRef.current = Date.now();
      setError(null);
      setLoading(false);
    },
    [userId, alwaysFresh]
  );

  useEffect(() => {
    if (!supabase) {
      setError("Supabase가 설정되지 않았습니다.");
      setLoading(false);
      return;
    }
    if (!userId) return;

    setLoading(true);
    void load(true);

    const onFocus = () => {
      void load(true);
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void load(true);
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [userId, load]);

  return { assignments, loading, error, reload: () => load(true) };
}