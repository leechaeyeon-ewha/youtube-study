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
    <div className="space-y-8">
      <div className="staff-page-hero-wrap">
        <StaffPageHero title="반" summary={heroSummary} />
      </div>

      <section className="panel overflow-hidden">
        {listInitialLoading ? (
          <StaffListSkeleton rows={5} />
        ) : (
        <div>
          {classIds.map((classId) => {
            const list = byClass.get(classId) ?? [];
            const title = getTitle(classId);
            const isEmpty = list.length === 0;
            return (
              <div key={classId} className="border-b border-slate-200 px-4 py-4 last:border-0 dark:border-zinc-800 md:px-6">
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  {title}
                  <span className="ml-2 text-sm font-normal text-slate-500">({list.length}명)</span>
                </h3>
                {isEmpty ? (
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">소속 학생이 없습니다.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                    {list.map((s) => (
                      <li key={s.id}>{s.full_name || s.email || s.id.slice(0, 8)}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          {unassigned.length > 0 && (
            <div className="border-b border-slate-200 px-4 py-4 last:border-0 dark:border-zinc-800 md:px-6">
              <h3 className="font-semibold text-slate-800 dark:text-white">
                반 미배정
                <span className="ml-2 text-sm font-normal text-slate-500">({unassigned.length}명)</span>
              </h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {unassigned.map((s) => (
                  <li key={s.id}>{s.full_name || s.email || s.id.slice(0, 8)}</li>
                ))}
              </ul>
            </div>
          )}
          {classIds.length === 0 && unassigned.length === 0 && (
            <div className="staff-panel-empty">담당 학생이 없습니다.</div>
          )}
        </div>
        )}
      </section>
    </div>
  );
}