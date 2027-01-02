"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { revalidateStudentPathsInBackground } from "@/lib/revalidateStudentClient";
import LoadingSpinner from "@/components/LoadingSpinner";
import StaffListSkeleton from "@/components/staff/StaffListSkeleton";
import StaffPageHero from "@/components/staff/StaffPageHero";
import Modal from "@/components/Modal";
import ListSortDropdown from "@/components/ListSortDropdown";
import StudentManageList, {
  type StudentManageRow,
  type StudentMenuAction,
} from "@/components/staff/StudentManageList";
import StudentAssignModal from "@/components/staff/StudentAssignModal";
import StudentGradeClassModal from "@/components/staff/StudentGradeClassModal";
import { sortArray, type ListSortOption } from "@/lib/listSort";
import {
  isStudentPasswordLongEnough,
  STUDENT_PASSWORD_MIN_ERROR,
} from "@/lib/auth/studentPasswordPolicy";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  report_token: string | null;
  is_report_enabled: boolean;
  parent_phone: string | null;
  class_id: string | null;
  grade?: string | null;
  enrollment_status?: "enrolled" | "withdrawn";
  teacher_id?: string | null;
}

interface ClassRow {
  id: string;
  title: string;
}

interface LibraryVideo {
  id: string;
  title: string;
  video_id: string;
  course_id: string | null;
  courses?: { id: string; title: string } | null;
}

interface LibraryCourseGroup {
  courseId: string | null;
  courseTitle: string;
  videos: LibraryVideo[];
}

import {
  getTeacherDashboardCacheGeneration,
  isTeacherDashboardCacheFresh,
  isTeacherDashboardCacheGenerationCurrent,
  peekTeacherDashboardCache,
  setTeacherDashboardCacheIfCurrent,
} from "@/lib/pageWarmup/teacherDashboard";
import { invalidateStaffListCachesAfterMutation } from "@/lib/pageWarmup/staffCacheInvalidate";
import { runStaffListRefreshInBackground } from "@/lib/staff/runStaffListRefreshInBackground";
import { staffListNeedsNetwork, type StaffListLoadOptions } from "@/lib/staff/staffListLoad";

export default function TeacherDashboardPage() {
  const { accessToken, userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [students, setStudents] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingClassId, setUpdatingClassId] = useState<string | null>(null);
  const [reportToggleUserId, setReportToggleUserId] = useState<string | null>(null);
  const [reportToggleMessage, setReportToggleMessage] = useState<{ type: "error"; text: string } | null>(
    null
  );
  const [assignUserId, setAssignUserId] = useState<string | null>(null);
  const [showAssignFromLibrary, setShowAssignFromLibrary] = useState(false);
  const [libraryGroups, setLibraryGroups] = useState<LibraryCourseGroup[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [assignFromLibraryVideoId, setAssignFromLibraryVideoId] = useState<string | null>(null);
  const [assignMessage, setAssignMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [expandedLibraryCourseKey, setExpandedLibraryCourseKey] = useState<string | null>(null);
  const [librarySearchTitle, setLibrarySearchTitle] = useState("");
  const [assignPlaylistCourseKey, setAssignPlaylistCourseKey] = useState<string | null>(null);
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [studentListSort, setStudentListSort] = useState<ListSortOption>("");
  const [addFullName, setAddFullName] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addMessage, setAddMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [gradeClassStudent, setGradeClassStudent] = useState<StudentManageRow | null>(null);
  const [gradeClassSaving, setGradeClassSaving] = useState(false);
  const [gradeClassSaveError, setGradeClassSaveError] = useState<string | null>(null);
  const [studentRegisterOpen, setStudentRegisterOpen] = useState(false);

  function refreshListsAfterMutation(): void {
    invalidateStaffListCachesAfterMutation();
    runStaffListRefreshInBackground(() => load({ force: true, background: true }));
  }

  async function load(opts?: StaffListLoadOptions) {
    if (!supabase || !userId) {
      setLoading(false);
      return;
    }

    const generationAtFetchStart = getTeacherDashboardCacheGeneration();
    const peeked = peekTeacherDashboardCache(userId);
    const needNetwork = staffListNeedsNetwork(opts, peeked, isTeacherDashboardCacheFresh);

    if (!opts?.background) {
      if (peeked) {
        setStudents(peeked.students as Profile[]);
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

    const authHeaders: Record<string, string> = accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : {};
    try {
      const [studentsRes, classesRes] = await Promise.all([
        fetch("/api/teacher/students", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
        fetch("/api/teacher/classes", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
      ]);
      if (!isTeacherDashboardCacheGenerationCurrent(generationAtFetchStart)) {
        return;
      }
      const nextStudents = Array.isArray(studentsRes) ? (studentsRes as Profile[]) : [];
      const nextClasses = Array.isArray(classesRes) ? (classesRes as ClassRow[]) : [];
      if (!isTeacherDashboardCacheGenerationCurrent(generationAtFetchStart)) {
        return;
      }
      setStudents(nextStudents);
      setClasses(nextClasses);
      setTeacherDashboardCacheIfCurrent(
        userId,
        { students: nextStudents, classes: nextClasses },
        generationAtFetchStart
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && userId) void load();
  }, [mounted, userId]);

  const enrolledCount = useMemo(
    () => students.filter((s) => (s.enrollment_status ?? "enrolled") === "enrolled").length,
    [students]
  );

  async function loadLibrary() {
    if (!supabase) return;
    setLibraryLoading(true);
    setLibraryGroups([]);
    try {
      const { data, error } = await supabase
        .from("videos")
        .select("id, title, video_id, course_id, courses(id, title)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (data ?? []) as LibraryVideo[];
      const byCourse = new Map<string | null, LibraryVideo[]>();
      for (const v of list) {
        const cid = v.course_id ?? null;
        if (!byCourse.has(cid)) byCourse.set(cid, []);
        byCourse.get(cid)!.push(v);
      }
      const groups: LibraryCourseGroup[] = [];
      byCourse.forEach((videos, courseId) => {
        const courseTitle = videos[0]?.courses && typeof videos[0].courses === "object" && !Array.isArray(videos[0].courses)
          ? (videos[0].courses as { title: string }).title
          : "기타 동영상";
        groups.push({ courseId, courseTitle, videos });
      });
      groups.sort((a, b) => (a.courseTitle || "").localeCompare(b.courseTitle || ""));
      setLibraryGroups(groups);
    } catch {
      setLibraryGroups([]);
    } finally {
      setLibraryLoading(false);
    }
  }

  useEffect(() => {
    if (showAssignFromLibrary && assignUserId) {
      loadLibrary();
      setExpandedLibraryCourseKey(null);
    }
  }, [showAssignFromLibrary, assignUserId]);

  /** 재생목록 전체 할당: 해당 목록의 모든 영상을 선택한 학생에게 한 번에 배정 (이미 배정된 건 스킵) */
  async function handleAssignPlaylistToStudent(courseKey: string, videoIds: string[]) {
    if (!assignUserId || videoIds.length === 0) return;
    setAssignPlaylistCourseKey(courseKey);
    setAssignMessage(null);
    try {
      if (!accessToken) {
        setAssignMessage({ type: "error", text: "로그인이 필요합니다." });
        return;
      }
      const res = await fetch("/api/teacher/assignments/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ student_id: assignUserId, video_ids: videoIds }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        inserted?: number;
        skipped?: number;
        ids?: string[];
        error?: string;
      };
      if (!res.ok) {
        setAssignMessage({
          type: "error",
          text: data.error || `배정에 실패했습니다. (${res.status})`,
        });
        return;
      }
      const inserted = data.inserted ?? 0;
      const skipped = data.skipped ?? 0;
      if (inserted === 0 && skipped === 0) {
        setAssignMessage({ type: "error", text: "배정할 수 있는 영상이 없습니다." });
        return;
      }
      setAssignMessage({
        type: "success",
        text:
          inserted > 0
            ? `${inserted}개를 배정했어요${skipped > 0 ? ` (이미 배정된 ${skipped}개 제외)` : ""}`
            : `새로 배정한 영상은 없어요. 이미 배정된 ${skipped}개였습니다.`,
      });
      if (Array.isArray(data.ids) && data.ids.length > 0) {
        revalidateStudentPathsInBackground(accessToken, data.ids);
      }
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAssignMessage({
        type: "error",
        text: err instanceof Error ? err.message : "재생목록 전체 할당에 실패했습니다.",
      });
    } finally {
      setAssignPlaylistCourseKey(null);
    }
  }

  async function handleStudentClassChange(
    studentId: string,
    classId: string | null
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!accessToken) {
      return { ok: false, message: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." };
    }
    setUpdatingClassId(studentId);
    try {
      const res = await fetch("/api/teacher/students", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ student_id: studentId, class_id: classId || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return { ok: false, message: data.error || "반 변경에 실패했습니다." };
      }
      refreshListsAfterMutation();
      return { ok: true };
    } catch {
      return { ok: false, message: "네트워크 오류로 반을 저장하지 못했습니다." };
    } finally {
      setUpdatingClassId(null);
    }
  }

  async function handleStudentGradeChange(
    studentId: string,
    grade: string | null
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!accessToken) {
      return { ok: false, message: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." };
    }
    const previousGrade = students.find((s) => s.id === studentId)?.grade ?? null;
    try {
      const res = await fetch("/api/teacher/students", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ student_id: studentId, grade: grade || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return { ok: false, message: data.error || "학년 변경에 실패했습니다." };
      }
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, grade: grade || null } : s))
      );
      void refreshListsAfterMutation();
      return { ok: true };
    } catch {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, grade: previousGrade } : s))
      );
      return { ok: false, message: "네트워크 오류로 학년을 저장하지 못했습니다." };
    }
  }

  function openAssignForStudent(studentId: string) {
    setAssignUserId(studentId);
    setAssignMessage(null);
    setShowAssignFromLibrary(true);
    setExpandedLibraryCourseKey(null);
    void loadLibrary();
  }

  function closeAssignModal() {
    setAssignUserId(null);
    setShowAssignFromLibrary(false);
    setAssignMessage(null);
  }

  async function saveGradeClassModal(grade: string | null, classId: string | null) {
    if (!gradeClassStudent) return;
    setGradeClassSaveError(null);
    setGradeClassSaving(true);
    try {
      const prev = gradeClassStudent;
      if ((prev.grade ?? null) !== grade) {
        const result = await handleStudentGradeChange(prev.id, grade);
        if (!result.ok) {
          setGradeClassSaveError(result.message);
          return;
        }
      }
      if ((prev.class_id ?? null) !== classId) {
        const result = await handleStudentClassChange(prev.id, classId);
        if (!result.ok) {
          setGradeClassSaveError(result.message);
          return;
        }
      }
      setGradeClassStudent(null);
    } finally {
      setGradeClassSaving(false);
    }
  }

  function handleStudentMenuAction(action: StudentMenuAction, student: StudentManageRow) {
    switch (action) {
      case "assign":
        openAssignForStudent(student.id);
        break;
      case "gradeClass":
        setGradeClassSaveError(null);
        setGradeClassStudent(student);
        break;
      case "copyReport":
        if (student.report_token) copyReportLink(student.report_token);
        break;
      default:
        break;
    }
  }

  async function handleReportToggle(studentId: string, currentEnabled: boolean) {
    if (!accessToken) {
      setReportToggleMessage({ type: "error", text: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." });
      return;
    }
    setReportToggleMessage(null);
    setReportToggleUserId(studentId);
    try {
      const res = await fetch("/api/teacher/students", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ student_id: studentId, is_report_enabled: !currentEnabled }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        refreshListsAfterMutation();
        return;
      }
      setReportToggleMessage({
        type: "error",
        text: data.error || "리포트 설정 변경에 실패했습니다.",
      });
    } catch {
      setReportToggleMessage({ type: "error", text: "리포트 설정 변경에 실패했습니다." });
    } finally {
      setReportToggleUserId(null);
    }
  }

  async function handleAssignFromLibrary(videoDbId: string) {
    if (!assignUserId) return;
    if (!accessToken) return;
    setAssignFromLibraryVideoId(videoDbId);
    setAssignMessage(null);
    try {
      const res = await fetch("/api/teacher/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ student_id: assignUserId, video_id: videoDbId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAssignMessage({ type: "error", text: data.error || "할당에 실패했습니다." });
        return;
      }
      setAssignMessage({ type: "success", text: "영상이 할당되었습니다." });
      if (data.id) {
        revalidateStudentPathsInBackground(accessToken, [data.id]);
      }
      refreshListsAfterMutation();
    } catch {
      setAssignMessage({ type: "error", text: "할당에 실패했습니다." });
    } finally {
      setAssignFromLibraryVideoId(null);
    }
  }

  function copyReportLink(token: string) {
    const url = typeof window !== "undefined" ? `${window.location.origin}/report/${token}` : "";
    if (url && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url);
      alert("리포트 링크가 클립보드에 복사되었습니다.");
    } else {
      prompt("아래 링크를 복사하세요.", url);
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || addLoading) return;
    const name = addFullName.trim();
    const pw = addPassword;
    if (!name) {
      setAddMessage({ type: "error", text: "이름을 입력해 주세요." });
      return;
    }
    if (!pw || !isStudentPasswordLongEnough(pw)) {
      setAddMessage({ type: "error", text: STUDENT_PASSWORD_MIN_ERROR });
      return;
    }
    setAddLoading(true);
    setAddMessage(null);
    try {
      const res = await fetch("/api/teacher/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ full_name: name, password: pw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddMessage({ type: "error", text: (data as { error?: string }).error || "등록에 실패했습니다." });
        return;
      }
      const registeredName = (data as { full_name?: string }).full_name || name;
      setAddFullName("");
      setAddPassword("");
      setAddMessage(null);
      setStudentRegisterOpen(false);
      alert(`${registeredName} 학생이 등록되었습니다.`);
      refreshListsAfterMutation();
    } catch {
      setAddMessage({ type: "error", text: "등록에 실패했습니다." });
    } finally {
      setAddLoading(false);
    }
  }

  const getClassTitle = (classId: string | null) => {
    if (!classId) return "";
    return classes.find((c) => c.id === classId)?.title ?? "";
  };

  const searchLower = studentSearchQuery.trim().toLowerCase();
  const studentsFiltered = students.filter(
    (s) =>
      !searchLower ||
      (s.full_name ?? "").toLowerCase().includes(searchLower) ||
      (s.email ?? "").toLowerCase().includes(searchLower)
  );

  const studentsDisplay = sortArray(
    studentsFiltered,
    studentListSort,
    (s) => s.full_name ?? s.email ?? "",
    (s) => (s as { created_at?: string | null }).created_at
  );

  if (!mounted) return null;

  const listInitialLoading = loading && students.length === 0;

  const heroSummary =
    !loading || students.length > 0 ? `담당 학생 ${enrolledCount}명` : null;

  return (
    <div className="staff-page-stack">
      <div className="staff-page-hero-wrap">
        <StaffPageHero
          title="학생"
          summary={heroSummary}
          actionLabel="학생 등록"
          onAction={() => setStudentRegisterOpen(true)}
        />
      </div>

      <Modal
        open={studentRegisterOpen}
        onClose={() => {
          if (!addLoading) {
            setStudentRegisterOpen(false);
            setAddMessage(null);
          }
        }}
        dismissDisabled={addLoading}
        labelledBy="teacher-student-register-title"
      >
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 id="teacher-student-register-title" className="stu-modal-h">
            학생 등록
          </h2>
          <form onSubmit={handleAddStudent} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="field min-w-[140px]">
              <span>이름</span>
              <input
                type="text"
                value={addFullName}
                onChange={(e) => setAddFullName(e.target.value)}
                placeholder="학생 이름"
                className="control sm"
                disabled={addLoading}
              />
            </label>
            <label className="field min-w-[140px]">
              <span>초기 비밀번호</span>
              <input
                type="password"
                value={addPassword}
                onChange={(e) => setAddPassword(e.target.value)}
                placeholder="6자 이상"
                minLength={6}
                autoComplete="new-password"
                className="control sm"
                disabled={addLoading}
              />
            </label>
            {addMessage?.type === "error" ? (
              <p className="w-full text-sm text-red-600 dark:text-red-400" role="alert">
                {addMessage.text}
              </p>
            ) : null}
            <button type="submit" disabled={addLoading} className="btn primary sm">
              {addLoading ? "등록 중..." : "등록"}
            </button>
          </form>
        </div>
      </Modal>

      <section className="panel stu-panel overflow-visible">
        <div className="stu-toolbar stu-toolbar-split">
          <label className="stu-search">
            <input
              type="search"
              value={studentSearchQuery}
              onChange={(e) => setStudentSearchQuery(e.target.value)}
              placeholder="이름으로 찾기"
              aria-label="이름으로 찾기"
            />
          </label>
          <ListSortDropdown value={studentListSort} onChange={setStudentListSort} />
        </div>
        {reportToggleMessage && (
          <p className="px-4 pb-2 text-sm text-red-600 dark:text-red-400 md:px-6" role="alert">
            {reportToggleMessage.text}
          </p>
        )}
        {listInitialLoading ? (
          <StaffListSkeleton />
        ) : (
          <StudentManageList
            students={studentsDisplay}
            enrollmentTab="enrolled"
            variant="teacher"
            getClassTitle={(id) => getClassTitle(id ?? null)}
            reportToggleUserId={reportToggleUserId}
            onReportToggle={handleReportToggle}
            onMenuAction={handleStudentMenuAction}
            actionLoadingId={updatingClassId}
            emptyMessage={
              studentSearchQuery.trim()
                ? "검색 결과가 없습니다."
                : "담당 학생이 없습니다. 위에서 학생을 등록하거나 관리자에게 할당을 요청하세요."
            }
          />
        )}
      </section>

      <StudentAssignModal
        open={assignUserId != null}
        studentName={
          students.find((s) => s.id === assignUserId)?.full_name ||
          students.find((s) => s.id === assignUserId)?.email ||
          "학생"
        }
        showUrlForm={false}
        assignUrl=""
        onAssignUrlChange={() => {}}
        onSubmitUrl={(e) => e.preventDefault()}
        assignLoading={false}
        assignMessage={assignMessage}
        onClose={closeAssignModal}
        libraryLoading={libraryLoading}
        libraryGroups={libraryGroups}
        librarySearchTitle={librarySearchTitle}
        onLibrarySearchTitleChange={setLibrarySearchTitle}
        expandedLibraryCourseKey={expandedLibraryCourseKey}
        onToggleCourseKey={setExpandedLibraryCourseKey}
        assignPlaylistCourseKey={assignPlaylistCourseKey}
        onAssignPlaylist={handleAssignPlaylistToStudent}
        assignFromLibraryVideoId={assignFromLibraryVideoId}
        onAssignVideo={handleAssignFromLibrary}
      />

      <StudentGradeClassModal
        open={gradeClassStudent != null}
        studentName={
          gradeClassStudent?.full_name || gradeClassStudent?.email || "학생"
        }
        initialGrade={gradeClassStudent?.grade ?? null}
        initialClassId={gradeClassStudent?.class_id ?? null}
        classes={classes}
        saving={gradeClassSaving || updatingClassId != null}
        saveError={gradeClassSaveError}
        onClose={() => {
          setGradeClassSaveError(null);
          setGradeClassStudent(null);
        }}
        onSave={saveGradeClassModal}
      />
    </div>
  );
}
