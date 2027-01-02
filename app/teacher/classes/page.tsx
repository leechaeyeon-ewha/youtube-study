"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import LoadingSpinner from "@/components/LoadingSpinner";
import StaffListSkeleton from "@/components/staff/StaffListSkeleton";
import StaffPageHero from "@/components/staff/StaffPageHero";
import {
  getTeacherClassesCacheGeneration,
  isTeacherClassesCacheFresh,
  isTeacherClassesCacheGenerationCurrent,
  peekTeacherClassesCache,
  setTeacherClassesCacheIfCurrent,
} from "@/lib/pageWarmup/teacherClasses";
import { staffListNeedsNetwork, type StaffListLoadOptions } from "@/lib/staff/staffListLoad";

interface StudentSummary {
  id: string;
  full_name: string | null;
  email: string | null;
  grade?: string | null;
  class_id: string | null;
}

interface ClassRow {
  id: string;
  title: string;
}

export default function TeacherClassesPage() {
  const { accessToken, userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load(opts?: StaffListLoadOptions) {
    if (!supabase || !userId) {
      setLoading(false);
      return;
    }

    const generationAtFetchStart = getTeacherClassesCacheGeneration();
    const peeked = peekTeacherClassesCache(userId);
    const needNetwork = staffListNeedsNetwork(opts, peeked, isTeacherClassesCacheFresh);

    if (!opts?.background) {
      if (peeked) {
        setStudents(peeked.students as StudentSummary[]);
        setClasses(peeked.classes as ClassRow[]);
        setLoading(false);
      } else if (needNetwork) {
        setLoading(true);
      }
      if (!needNetwork) {
        return;
      }
    } else if (!needNetwork) {
      return;
    }

    const authHeaders: Record<string, string> = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    const [studentsRes, classesRes] = await Promise.all([
      fetch("/api/teacher/students", { headers: authHeaders, cache: "no-store" }).then((r) =>
        r.ok ? r.json() : []
      ),
      fetch("/api/teacher/classes", { headers: authHeaders, cache: "no-store" }).then((r) =>
        r.ok ? r.json() : []
      ),
    ]);
    if (!isTeacherClassesCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }
    const nextStudents = Array.isArray(studentsRes) ? studentsRes : [];
    const nextClasses = Array.isArray(classesRes) ? classesRes : [];
    if (!isTeacherClassesCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }
    setStudents(nextStudents);
    setClasses(nextClasses);
    setTeacherClassesCacheIfCurrent(
      userId,
      { students: nextStudents, classes: nextClasses },
      generationAtFetchStart
    );
    setLoading(false);
  }

  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    void load();
  }, [userId]);

  if (!mounted) return null;

  const listInitialLoading = loading && students.length === 0 && classes.length === 0;

  if (!supabase) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const byClass = new Map<string | null, StudentSummary[]>();
  for (const s of students) {
    const cid = s.class_id ?? null;
    const list = byClass.get(cid) ?? [];
    list.push(s);
    byClass.set(cid, list);
  }
  const unassigned = byClass.get(null) ?? [];
  const classIds = classes.map((c) => c.id);
  const getTitle = (classId: string | null) => {
    if (!classId) return "반 미배정";
    return classes.find((c) => c.id === classId)?.title ?? classId;
  };

  const heroSummary =
    !loading || students.length > 0
      ? `반 ${classIds.length}개 · 학생 ${students.length}명`
      : null;

  return (
    <div className="staff-page-stack">
      <div className="staff-page-hero-wrap">
        <StaffPageHero title="반" summary={heroSummary} />
      </div>

      <section className="panel staff-cls-list-panel">
        {listInitialLoading ? (
          <StaffListSkeleton rows={5} />
        ) : classIds.length === 0 && unassigned.length === 0 ? (
          <div className="staff-panel-empty">담당 학생이 없습니다.</div>
        ) : (
          <ul className="staff-cls-row-list">
            {classIds.map((classId) => {
              const list = byClass.get(classId) ?? [];
              const title = getTitle(classId);
              return (
                <li key={classId} className="staff-cls-row staff-cls-row-static">
                  <div className="staff-cls-row-main min-w-0">
                    <span className="staff-cls-row-title">{title}</span>
                    {students.length > 0 ? (
                      <span className="staff-cls-row-count">{list.length}명</span>
                    ) : null}
                  </div>
                </li>
              );
            })}
            {unassigned.length > 0 ? (
              <li className="staff-cls-row staff-cls-row-static">
                <div className="staff-cls-row-main min-w-0">
                  <span className="staff-cls-row-title">반 미배정</span>
                  <span className="staff-cls-row-count">{unassigned.length}명</span>
                </div>
              </li>
            ) : null}
          </ul>
        )}
      </section>
    </div>
  );
}