"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { getThumbnailUrl } from "@/lib/youtube";
import { revalidateStudentPathsInBackground } from "@/lib/revalidateStudentClient";
import LoadingSpinner from "@/components/LoadingSpinner";
import StaffListSkeleton from "@/components/staff/StaffListSkeleton";
import StaffPageHero from "@/components/staff/StaffPageHero";
import StaffOverflowMenu from "@/components/staff/StaffOverflowMenu";
import Modal from "@/components/Modal";
import ListSortDropdown from "@/components/ListSortDropdown";
import { sortArray, type ListSortOption } from "@/lib/listSort";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  class_id: string | null;
  enrollment_status?: "enrolled" | "withdrawn";
}

interface ClassRow {
  id: string;
  title: string;
  created_at?: string | null;
}

interface VideoWithCourse {
  id: string;
  title: string;
  video_id: string;
  course_id: string | null;
  courses: { id: string; title: string } | null;
}

interface CourseGroup {
  courseId: string | null;
  courseTitle: string;
  videos: VideoWithCourse[];
}

import {
  getAdminClassesCacheGeneration,
  isAdminClassesCacheFresh,
  isAdminClassesCacheGenerationCurrent,
  peekAdminClassesCache,
  setAdminClassesCacheIfCurrent,
} from "@/lib/pageWarmup/adminClasses";
import { invalidateStaffListCachesAfterMutation } from "@/lib/pageWarmup/staffCacheInvalidate";
import { runStaffListRefreshInBackground } from "@/lib/staff/runStaffListRefreshInBackground";
import { staffListNeedsNetwork, type StaffListLoadOptions } from "@/lib/staff/staffListLoad";
import { fetchAllClasses, fetchAllVideosWithCoursesBasic } from "@/lib/supabasePaginatedFetch";

export default function AdminClassesPage() {
  const { accessToken, userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [classProgress, setClassProgress] = useState<Record<string, number>>({});
  const [classAssignmentCounts, setClassAssignmentCounts] = useState<Record<string, number>>({});
  const [classProgressError, setClassProgressError] = useState<string | null>(null);
  const [classProgressLoading, setClassProgressLoading] = useState(false);
  const [courseGroups, setCourseGroups] = useState<CourseGroup[]>([]);

  const [newClassTitle, setNewClassTitle] = useState("");
  const [addClassLoading, setAddClassLoading] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editClassLoading, setEditClassLoading] = useState(false);

  const [bulkAssignClassId, setBulkAssignClassId] = useState("");
  const [bulkAssignVideoIds, setBulkAssignVideoIds] = useState<string[]>([]);
  const [bulkAssignLoading, setBulkAssignLoading] = useState(false);
  const [bulkAssignMessage, setBulkAssignMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [videoSourceTab, setVideoSourceTab] = useState<"playlist" | "single">("playlist");
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [videoSearchTitle, setVideoSearchTitle] = useState("");
  /** 반 카드 클릭 시 해당 반 학생 목록 표시 */
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  /** 반에 학생 추가: 선택한 학생 ID 목록 */
  const [addToClassSelectedIds, setAddToClassSelectedIds] = useState<string[]>([]);
  const [addToClassLoading, setAddToClassLoading] = useState(false);
  const [addToClassMessage, setAddToClassMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [removeFromClassStudentId, setRemoveFromClassStudentId] = useState<string | null>(null);
  const [classListSort, setClassListSort] = useState<ListSortOption>("");
  const [classProgressReady, setClassProgressReady] = useState(false);
  const [progressDetailsOpen, setProgressDetailsOpen] = useState(false);
  const [classRegisterOpen, setClassRegisterOpen] = useState(false);
  const [addClassError, setAddClassError] = useState<string | null>(null);

  async function fetchClassProgressSummary(): Promise<
    | { ok: true; classProgress: Record<string, number>; classAssignmentCounts: Record<string, number> }
    | { ok: false; error: string }
  > {
    const authHeaders: Record<string, string> = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    const r = await fetch("/api/admin/class-progress-summary", {
      headers: authHeaders,
      cache: "no-store",
    });
    const json = (await r.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      classProgress?: Record<string, number>;
      classAssignmentCounts?: Record<string, number>;
    };
    if (!r.ok || json.ok === false) {
      return { ok: false, error: json.error ?? `요청 실패 (${r.status})` };
    }
    return {
      ok: true,
      classProgress: json.classProgress ?? {},
      classAssignmentCounts: json.classAssignmentCounts ?? {},
    };
  }

  async function reloadClassProgress() {
    setClassProgressLoading(true);
    setClassProgressError(null);
    try {
      const result = await fetchClassProgressSummary();
      if (!result.ok) {
        setClassProgressError(result.error);
        setClassProgress({});
        setClassAssignmentCounts({});
        return;
      }
      setClassProgress(result.classProgress);
      setClassAssignmentCounts(result.classAssignmentCounts);
      setClassProgressError(null);
      setClassProgressReady(true);
    } finally {
      setClassProgressLoading(false);
    }
  }

  function applyCoreFromCache(cached: {
    students: unknown[];
    classes: unknown[];
    courseGroups: unknown[];
  }) {
    setStudents(cached.students as Profile[]);
    setClasses(cached.classes as ClassRow[]);
    setCourseGroups(cached.courseGroups as CourseGroup[]);
  }

  function buildCourseGroupsFromVideos(videosResult: { error: unknown; data: unknown }): CourseGroup[] {
    let nextGroups: CourseGroup[] = [];
    if (!videosResult.error && videosResult.data) {
      const list = videosResult.data as VideoWithCourse[];
      const normalized = list.map((row) => ({
        ...row,
        courses: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses ?? null,
      }));
      const byCourse = new Map<string | null, VideoWithCourse[]>();
      for (const v of normalized) {
        const cid = v.course_id ?? null;
        if (!byCourse.has(cid)) byCourse.set(cid, []);
        byCourse.get(cid)!.push(v);
      }
      byCourse.forEach((videos, courseId) => {
        const courseTitle = videos[0]?.courses?.title ?? "기타 영상";
        nextGroups.push({ courseId, courseTitle, videos });
      });
      nextGroups.sort((a, b) => {
        if (a.courseId == null) return 1;
        if (b.courseId == null) return -1;
        return a.courseTitle.localeCompare(b.courseTitle);
      });
    }
    return nextGroups;
  }

  function refreshListsAfterMutation(): void {
    invalidateStaffListCachesAfterMutation();
    setClassProgressReady(false);
    runStaffListRefreshInBackground(async () => {
      await load({ force: true, background: true });
      if (progressDetailsOpen) {
        await reloadClassProgress();
      }
    });
  }

  async function load(opts?: StaffListLoadOptions) {
    if (!supabase || !userId) {
      setLoading(false);
      return;
    }

    const generationAtFetchStart = getAdminClassesCacheGeneration();
    const peeked = peekAdminClassesCache(userId);
    const needNetwork = staffListNeedsNetwork(opts, peeked, isAdminClassesCacheFresh);

    if (!opts?.background) {
      if (peeked) {
        applyCoreFromCache(peeked);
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
    const [studentsRes, classesResult, videosResult] = await Promise.all([
      fetch("/api/admin/students", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
      fetchAllClasses(supabase, "id, title, created_at"),
      fetchAllVideosWithCoursesBasic(supabase),
    ]);

    if (!isAdminClassesCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }

    const studentsList = Array.isArray(studentsRes) ? (studentsRes as Profile[]) : [];
    const nextClasses = classesResult.error ? [] : ((classesResult.data as ClassRow[]) ?? []);
    const nextGroups = buildCourseGroupsFromVideos(videosResult);

    if (!isAdminClassesCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }

    setStudents(studentsList);
    setClasses(nextClasses);
    setCourseGroups(nextGroups);
    setLoading(false);

    setAdminClassesCacheIfCurrent(
      userId,
      {
        students: studentsList,
        classes: nextClasses,
        courseGroups: nextGroups,
      },
      generationAtFetchStart
    );
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    void load();
  }, [userId]);

  useEffect(() => {
    if (progressDetailsOpen && !classProgressReady && !classProgressLoading) {
      void reloadClassProgress();
    }
  }, [progressDetailsOpen, classProgressReady, classProgressLoading]);

  if (!mounted) return null;

  const listInitialLoading = loading && classes.length === 0 && students.length === 0;

  if (!supabase) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const playlistGroups = courseGroups.filter((g) => g.courseId !== null);
  const allVideos = courseGroups.flatMap((g) => g.videos);
  const standaloneVideos = allVideos.filter((v) => !v.course_id);
  const searchLower = videoSearchTitle.trim().toLowerCase();
  const filteredPlaylistGroups = playlistGroups
    .map((g) => ({
      ...g,
      videos: searchLower ? g.videos.filter((v) => (v.title || "").toLowerCase().includes(searchLower)) : g.videos,
    }))
    .filter((g) => g.videos.length > 0);
  const filteredStandaloneVideos = searchLower
    ? standaloneVideos.filter((v) => (v.title || "").toLowerCase().includes(searchLower))
    : standaloneVideos;

  const classesDisplay = sortArray(
    classes,
    classListSort,
    (c) => c.title,
    (c) => c.created_at
  );

  async function handleAddClass(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !newClassTitle.trim()) return;
    setAddClassError(null);
    setAddClassLoading(true);
    try {
      const title = newClassTitle.trim();
      const { error } = await supabase.from("classes").insert({ title });
      if (error) {
        setAddClassError(error.message || "반 추가에 실패했습니다.");
        return;
      }
      setNewClassTitle("");
      setClassRegisterOpen(false);
      alert(`"${title}" 반이 만들어졌습니다.`);
      refreshListsAfterMutation();
    } finally {
      setAddClassLoading(false);
    }
  }

  async function handleDeleteClass(classId: string) {
    if (!supabase || !confirm("이 반을 삭제할까요? 소속 학생의 반 정보만 해제됩니다.")) return;
    if (editingClassId === classId) setEditingClassId(null);
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ class_id: null })
      .eq("role", "student")
      .eq("class_id", classId);
    if (profileError) {
      alert(profileError.message || "학생 반 정보 해제에 실패했습니다.");
      return;
    }
    const { error: classError } = await supabase.from("classes").delete().eq("id", classId);
    if (classError) {
      alert(classError.message || "반 삭제에 실패했습니다.");
      return;
    }
    refreshListsAfterMutation();
  }

  async function handleSaveClassTitle(classId: string) {
    const title = editingTitle.trim();
    if (!supabase || !title) return;
    setEditClassLoading(true);
    try {
      const { error } = await supabase.from("classes").update({ title }).eq("id", classId);
      if (error) throw error;
      setEditingClassId(null);
      setEditingTitle("");
      refreshListsAfterMutation();
    } catch (_err: unknown) {
      alert("반 이름 수정에 실패했습니다.");
    } finally {
      setEditClassLoading(false);
    }
  }

  async function handleBulkAssignToClass(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !bulkAssignClassId || bulkAssignVideoIds.length === 0) {
      setBulkAssignMessage({ type: "error", text: "반과 영상을 선택해 주세요." });
      return;
    }
    setBulkAssignLoading(true);
    setBulkAssignMessage(null);
    try {
      const studentIds = students.filter((s) => s.class_id === bulkAssignClassId).map((s) => s.id);
      if (studentIds.length === 0) {
        setBulkAssignMessage({ type: "error", text: "선택한 반에 소속 학생이 없습니다." });
        setBulkAssignLoading(false);
        return;
      }
      let inserted = 0;
      const newIds: string[] = [];
      for (const videoId of bulkAssignVideoIds) {
        // 영상별 스킵 방지 기본값 조회 (없으면 true)
        let preventSkip = true;
        try {
          const { data: videoRow, error: videoErr } = await supabase
            .from("videos")
            .select("prevent_skip_default")
            .eq("id", videoId)
            .single();
          if (!videoErr && videoRow && typeof (videoRow as any).prevent_skip_default === "boolean") {
            preventSkip = (videoRow as any).prevent_skip_default as boolean;
          }
        } catch {
          // ignore
        }

        for (const userId of studentIds) {
          const { data: row, error } = await supabase
            .from("assignments")
            .insert({
              user_id: userId,
              video_id: videoId,
              is_completed: false,
              progress_percent: 0,
              last_position: 0,
              is_visible: true,
              is_weekly_assignment: false,
              prevent_skip: preventSkip,
            })
            .select("id")
            .single();
          if (!error) {
            inserted += 1;
            if (row?.id) newIds.push(row.id);
          }
        }
      }
      const className = classes.find((c) => c.id === bulkAssignClassId)?.title ?? "반";
      setBulkAssignMessage({ type: "success", text: `${className}에 ${inserted}건 배정되었습니다. (이미 있던 건 제외)` });
      setBulkAssignVideoIds([]);
      if (accessToken && newIds.length > 0) {
        revalidateStudentPathsInBackground(accessToken, newIds);
      }
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setBulkAssignMessage({ type: "error", text: err instanceof Error ? err.message : "배정 실패" });
    } finally {
      setBulkAssignLoading(false);
    }
  }

  function toggleBulkVideo(videoId: string) {
    setBulkAssignVideoIds((prev) =>
      prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId]
    );
  }

  function toggleAddToClassStudent(studentId: string) {
    setAddToClassSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  }

  async function handleAddStudentsToClass(classId: string) {
    if (!supabase || addToClassSelectedIds.length === 0) return;
    setAddToClassLoading(true);
    setAddToClassMessage(null);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ class_id: classId })
        .in("id", addToClassSelectedIds);
      if (error) throw error;
      const className = classes.find((c) => c.id === classId)?.title ?? "반";
      setAddToClassMessage({ type: "success", text: `${addToClassSelectedIds.length}명을 ${className}에 추가했습니다.` });
      setAddToClassSelectedIds([]);
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAddToClassMessage({ type: "error", text: err instanceof Error ? err.message : "추가 실패" });
    } finally {
      setAddToClassLoading(false);
    }
  }

  async function handleRemoveStudentFromClass(
    studentId: string,
    classId: string,
    displayName: string
  ) {
    if (!supabase) return;
    if (
      !confirm(
        `"${displayName}" 학생을 이 반에서 제거할까요?\n(학생 계정은 유지되며 반 소속만 해제됩니다.)`
      )
    ) {
      return;
    }
    setRemoveFromClassStudentId(studentId);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ class_id: null })
        .eq("id", studentId)
        .eq("class_id", classId);
      if (error) {
        alert(error.message || "반에서 제거에 실패했습니다.");
        return;
      }
      refreshListsAfterMutation();
    } finally {
      setRemoveFromClassStudentId(null);
    }
  }

  const heroSummary = !loading || classes.length > 0 ? `반 ${classes.length}개` : null;

  return (
    <div className="staff-page-stack">
      <div className="staff-page-hero-wrap">
        <StaffPageHero
          title="반"
          summary={heroSummary}
          actionLabel="반 만들기"
          onAction={() => setClassRegisterOpen(true)}
        />
      </div>

      <Modal
        open={classRegisterOpen}
        onClose={() => {
          if (!addClassLoading) {
            setClassRegisterOpen(false);
            setAddClassError(null);
          }
        }}
        dismissDisabled={addClassLoading}
        labelledBy="admin-class-register-title"
      >
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 id="admin-class-register-title" className="stu-modal-h">
            반 만들기
          </h2>
          <form onSubmit={handleAddClass} className="mt-4 flex flex-wrap items-end gap-3">
            <div className="field min-w-[160px]">
              <span>반 이름</span>
              <input
                type="text"
                value={newClassTitle}
                onChange={(e) => setNewClassTitle(e.target.value)}
                placeholder="예: 중1-A"
                className="control w-full"
                disabled={addClassLoading}
              />
            </div>
            {addClassError ? (
              <p className="w-full text-sm text-red-600 dark:text-red-400" role="alert">
                {addClassError}
              </p>
            ) : null}
            <div className="flex w-full flex-wrap gap-2">
              <button
                type="button"
                className="btn ghost sm"
                disabled={addClassLoading}
                onClick={() => {
                  setClassRegisterOpen(false);
                  setAddClassError(null);
                }}
              >
                취소
              </button>
              <button
                type="submit"
                disabled={addClassLoading || !newClassTitle.trim()}
                className="btn primary sm"
              >
                {addClassLoading ? "추가 중..." : "반 추가"}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* 반별 평균 진도율 — 기본 접힘, 반 클릭 시 해당 반 학생 목록 표시 */}
      {classes.length > 0 && (
        <details
          className="staff-cls-progress panel"
          onToggle={(e) => setProgressDetailsOpen(e.currentTarget.open)}
        >
          <summary>반별 평균 진도율</summary>
          <p className="staff-cls-progress-hint">
            반을 클릭하면 해당 반에 속한 학생을 보고, 여러 학생을 선택해 한 번에 반에 추가할 수 있습니다.
          </p>
          {classProgressLoading && !classProgressReady ? (
            <StaffListSkeleton rows={3} />
          ) : null}
          {classProgressError ? (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              <p>불러오지 못했어요.</p>
              <button
                type="button"
                onClick={() => void reloadClassProgress()}
                disabled={classProgressLoading}
                className="btn ghost sm mt-2"
              >
                {classProgressLoading ? "불러오는 중…" : "다시 시도"}
              </button>
            </div>
          ) : null}
          <div className="staff-cls-progress-list">
            {classes.map((c) => {
              const classStudents = students.filter((s) => s.class_id === c.id);
              const isExpanded = expandedClassId === c.id;
              const assignmentCount = classAssignmentCounts[c.id] ?? 0;
              const pct = classProgress[c.id] ?? 0;
              const progressLabel = !classProgressReady
                ? "—"
                : classProgressError
                  ? "—"
                  : classStudents.length === 0
                    ? "학생 없음"
                    : assignmentCount === 0
                      ? "배정 없음"
                      : `${pct}%`;
              const showMeter =
                classProgressReady &&
                !classProgressError &&
                classStudents.length > 0 &&
                assignmentCount > 0;
              const low = showMeter && pct > 0 && pct < 50;
              return (
                <div key={c.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setExpandedClassId(isExpanded ? null : c.id);
                      if (!isExpanded) {
                        setAddToClassSelectedIds([]);
                        setAddToClassMessage(null);
                      }
                    }}
                    className={`staff-cls-progress-row${isExpanded ? " is-on" : ""}`}
                  >
                    <span>
                      <b>{c.title}</b>
                      <small>{classStudents.length}명</small>
                    </span>
                    <span className={`pct${low ? " low" : ""}${!showMeter ? " text-muted" : ""}`}>
                      {progressLabel}
                    </span>
                    {showMeter ? (
                      <span className={`meter${low ? " warn" : ""}`} aria-hidden>
                        <i style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                      </span>
                    ) : (
                      <span className="meter" aria-hidden />
                    )}
                  </button>
                  {isExpanded && (
                    <div className="staff-cls-expand">
                      <p className="staff-cls-expand-label">소속 학생</p>
                      {classStudents.length === 0 ? (
                        <p className="staff-cls-expand-muted">소속 학생이 없습니다.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {classStudents.map((s) => (
                            <li
                              key={s.id}
                              className="staff-cls-expand-row"
                            >
                              <span className="min-w-0 truncate">
                                {s.full_name || s.email || s.id.slice(0, 8)}
                              </span>
                              <button
                                type="button"
                                disabled={removeFromClassStudentId === s.id}
                                onClick={() =>
                                  handleRemoveStudentFromClass(
                                    s.id,
                                    c.id,
                                    s.full_name || s.email || "학생"
                                  )
                                }
                                className="shrink-0 text-xs text-red-600 hover:underline disabled:opacity-50 dark:text-red-400"
                              >
                                {removeFromClassStudentId === s.id ? "제거 중..." : "제거"}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="staff-cls-expand-divider">
                        <p className="staff-cls-expand-label">이 반에 학생 추가</p>
                        {(() => {
                          const notInClass = students.filter(
                            (s) =>
                              s.class_id !== c.id &&
                              (s.enrollment_status ?? "enrolled") === "enrolled"
                          );
                          if (notInClass.length === 0) {
                            return <p className="staff-cls-expand-muted">추가할 수 있는 학생이 없습니다. (모든 학생이 이미 이 반에 있거나 다른 반에 소속되어 있습니다)</p>;
                          }
                          return (
                            <>
                              <p className="assign-detail-hint mb-2">추가할 학생을 선택한 뒤 버튼을 누르세요.</p>
                              <ul className="staff-cls-pick-list">
                                {notInClass.map((s) => (
                                  <li key={s.id}>
                                    <input
                                      type="checkbox"
                                      id={`add-${c.id}-${s.id}`}
                                      checked={addToClassSelectedIds.includes(s.id)}
                                      onChange={() => toggleAddToClassStudent(s.id)}
                                      className="check"
                                    />
                                    <label htmlFor={`add-${c.id}-${s.id}`}>
                                      {s.full_name || s.email || s.id.slice(0, 8)}
                                    </label>
                                  </li>
                                ))}
                              </ul>
                              {addToClassMessage && (
                                <p className={`mb-2 text-sm ${addToClassMessage.type === "success" ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                                  {addToClassMessage.text}
                                </p>
                              )}
                              <button
                                type="button"
                                disabled={addToClassLoading || addToClassSelectedIds.length === 0}
                                onClick={() => handleAddStudentsToClass(c.id)}
                                className="btn primary sm"
                              >
                                {addToClassLoading ? "추가 중..." : `선택한 ${addToClassSelectedIds.length}명 반에 추가`}
                              </button>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      )}

      {/* 반 목록 */}
      <section className="panel staff-cls-list-panel">
        {listInitialLoading ? (
          <StaffListSkeleton rows={4} />
        ) : classes.length > 0 ? (
          <>
            <div className="staff-cls-list-sort">
              <ListSortDropdown value={classListSort} onChange={setClassListSort} />
            </div>
            <ul className="staff-cls-row-list">
              {classesDisplay.map((c) => {
                const studentCount = students.filter((s) => s.class_id === c.id).length;
                return (
                  <li key={c.id} className="staff-cls-row">
                    {editingClassId === c.id ? (
                      <div className="staff-cls-row-edit">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void handleSaveClassTitle(c.id);
                            if (e.key === "Escape") setEditingClassId(null);
                          }}
                          placeholder="예: 중2-A"
                          className="control sm min-w-0 flex-1"
                          autoFocus
                        />
                        <button
                          type="button"
                          disabled={editClassLoading || !editingTitle.trim()}
                          onClick={() => void handleSaveClassTitle(c.id)}
                          className="btn primary sm"
                        >
                          {editClassLoading ? "저장 중…" : "저장"}
                        </button>
                        <button
                          type="button"
                          disabled={editClassLoading}
                          onClick={() => {
                            setEditingClassId(null);
                            setEditingTitle("");
                          }}
                          className="btn ghost sm"
                        >
                          취소
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="staff-cls-row-main min-w-0">
                          <span className="staff-cls-row-title">{c.title}</span>
                          {students.length > 0 ? (
                            <span className="staff-cls-row-count">{studentCount}명</span>
                          ) : null}
                        </div>
                        <StaffOverflowMenu
                          ariaLabel={`${c.title} 반 메뉴`}
                          items={[
                            {
                              id: "edit",
                              label: "수정",
                              section: "primary",
                              onClick: () => {
                                setEditingClassId(c.id);
                                setEditingTitle(c.title);
                              },
                            },
                            {
                              id: "del",
                              label: "삭제",
                              section: "danger",
                              danger: true,
                              onClick: () => void handleDeleteClass(c.id),
                            },
                          ]}
                        />
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </section>

      {/* 반에 영상 일괄 배정 */}
      {classes.length > 0 && (playlistGroups.length > 0 || standaloneVideos.length > 0) && (
        <section className="panel p-4 sm:p-6">
          <div className="panel-h">
            <h3>반에 영상 일괄 배정</h3>
          </div>
          <form onSubmit={handleBulkAssignToClass} className="space-y-4">
            <div className="field max-w-xs">
              <span>반 선택</span>
              <select
                value={bulkAssignClassId}
                onChange={(e) => setBulkAssignClassId(e.target.value)}
                className="control w-full max-w-xs"
              >
                <option value="">선택</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <span>영상 선택</span>
              <div className="seg-search-toolbar mb-3">
                <div className="seg" role="group" aria-label="영상 소스">
                  <button
                    type="button"
                    aria-pressed={videoSourceTab === "playlist"}
                    onClick={() => setVideoSourceTab("playlist")}
                  >
                    등록된 재생목록
                  </button>
                  <button
                    type="button"
                    aria-pressed={videoSourceTab === "single"}
                    onClick={() => setVideoSourceTab("single")}
                  >
                    등록된 영상
                  </button>
                </div>
                {(playlistGroups.length > 0 || standaloneVideos.length > 0) && (
                  <input
                    type="text"
                    value={videoSearchTitle}
                    onChange={(e) => setVideoSearchTitle(e.target.value)}
                    placeholder="제목으로 검색..."
                    className="control seg-search-input"
                  />
                )}
              </div>

              <div className="max-h-80 overflow-y-auto rounded-xl border-2 border-[var(--ink)] bg-[var(--surface)] shadow-[var(--hard-sm)]">
                {videoSourceTab === "playlist" ? (
                  filteredPlaylistGroups.length === 0 ? (
                    <p className="staff-panel-empty p-4">
                      {videoSearchTitle.trim() && (playlistGroups.length > 0 || standaloneVideos.length > 0)
                        ? "제목에 맞는 영상이 없습니다."
                        : "등록된 재생목록이 없습니다."}
                    </p>
                  ) : (
                    <ul className="staff-cls-bulk-list">
                      {filteredPlaylistGroups.map((group) => {
                        const ids = group.videos.map((v) => v.id);
                        const allInGroupSelected = ids.length > 0 && ids.every((id) => bulkAssignVideoIds.includes(id));
                        const isExpanded = expandedCourseId === group.courseId;
                        return (
                          <li key={group.courseId ?? "none"}>
                            <div className="staff-cls-bulk-row">
                              <input
                                type="checkbox"
                                checked={allInGroupSelected}
                                onChange={() => {
                                  if (allInGroupSelected) {
                                    setBulkAssignVideoIds((prev) => prev.filter((id) => !ids.includes(id)));
                                  } else {
                                    setBulkAssignVideoIds((prev) => [...new Set([...prev, ...ids])]);
                                  }
                                }}
                                className="check mt-0.5"
                                aria-label={`${group.courseTitle} 전체 선택`}
                              />
                              <div className="staff-cls-bulk-main min-w-0">
                                <span className="staff-cls-bulk-title">
                                  {group.courseTitle}
                                  <span className="staff-cls-bulk-count-inline">
                                    {" "}
                                    ({group.videos.length}개)
                                  </span>
                                </span>
                                <div className="staff-cls-bulk-meta">
                                  <span className="staff-cls-bulk-count-block">
                                    {group.videos.length}개 영상
                                  </span>
                                  <button
                                    type="button"
                                    className="staff-cls-bulk-toggle linkish"
                                    aria-expanded={isExpanded}
                                    onClick={() =>
                                      setExpandedCourseId(
                                        isExpanded ? null : (group.courseId as string | null)
                                      )
                                    }
                                  >
                                    {isExpanded ? "영상 보기 ▲" : "영상 보기 ▼"}
                                  </button>
                                </div>
                              </div>
                            </div>
                            {isExpanded && (
                              <ul className="panel-list-rows staff-cls-bulk-nested">
                                {group.videos.map((v) => (
                                  <li key={v.id}>
                                    <input
                                      type="checkbox"
                                      checked={bulkAssignVideoIds.includes(v.id)}
                                      onChange={() => toggleBulkVideo(v.id)}
                                      className="check"
                                    />
                                    <div className="staff-cls-thumb">
                                      <img src={getThumbnailUrl(v.video_id)} alt="" loading="lazy" />
                                    </div>
                                    <span className="staff-cls-video-title">{v.title}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )
                ) : (
                  filteredStandaloneVideos.length === 0 ? (
                    <p className="staff-panel-empty p-4">
                      {videoSearchTitle.trim() && standaloneVideos.length > 0 ? "제목에 맞는 영상이 없습니다." : "등록된 영상이 없습니다."}
                    </p>
                  ) : (
                    <ul className="panel-list-rows">
                      {filteredStandaloneVideos.map((v) => (
                        <li key={v.id} className="staff-cls-standalone-row">
                          <input
                            type="checkbox"
                            checked={bulkAssignVideoIds.includes(v.id)}
                            onChange={() => toggleBulkVideo(v.id)}
                            className="check"
                          />
                          <div className="staff-cls-thumb">
                            <img src={getThumbnailUrl(v.video_id)} alt="" loading="lazy" />
                          </div>
                          <span className="staff-cls-video-title">{v.title}</span>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            </div>

            {bulkAssignMessage && (
              <p className={bulkAssignMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}>
                {bulkAssignMessage.text}
              </p>
            )}
            <button
              type="submit"
              disabled={bulkAssignLoading || !bulkAssignClassId || bulkAssignVideoIds.length === 0}
              className="btn primary"
            >
              {bulkAssignLoading ? "배정 중..." : "선택 영상 선택 반에 배정"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
