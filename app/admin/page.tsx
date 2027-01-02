"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { useViewStateRestore } from "@/lib/useViewStateRestore";
import { extractYoutubeVideoId } from "@/lib/youtube";
import { revalidateStudentPathsInBackground } from "@/lib/revalidateStudentClient";
import LoadingSpinner from "@/components/LoadingSpinner";
import StaffListSkeleton from "@/components/staff/StaffListSkeleton";
import StaffPageHero from "@/components/staff/StaffPageHero";
import ListSortDropdown from "@/components/ListSortDropdown";
import Modal from "@/components/Modal";
import StudentManageList, {
  type StudentManageRow,
  type StudentMenuAction,
} from "@/components/staff/StudentManageList";
import StudentAssignModal from "@/components/staff/StudentAssignModal";
import StudentGradeClassModal from "@/components/staff/StudentGradeClassModal";
import StudentDeleteModal from "@/components/staff/StudentDeleteModal";
import { sortArray, type ListSortOption } from "@/lib/listSort";
import {
  getAdminDashboardCacheGeneration,
  isAdminDashboardCacheFresh,
  isAdminDashboardCacheGenerationCurrent,
  peekAdminDashboardCache,
  setAdminDashboardCacheIfCurrent,
} from "@/lib/pageWarmup/adminDashboard";
import { invalidateStaffListCachesAfterMutation } from "@/lib/pageWarmup/staffCacheInvalidate";
import { runStaffListRefreshInBackground } from "@/lib/staff/runStaffListRefreshInBackground";
import { staffListNeedsNetwork, type StaffListLoadOptions } from "@/lib/staff/staffListLoad";
import { fetchAllClasses } from "@/lib/supabasePaginatedFetch";
import { requestAdminBackfillVideoDurations } from "@/lib/admin/requestBackfillVideoDurations";
import { registerOrRestoreStandaloneYoutubeVideo } from "@/lib/videoCourseLifecycle";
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
  /** 학년 (중1~고3). 없으면 null */
  grade?: string | null;
  enrollment_status?: "enrolled" | "withdrawn";
  /** 담당 강사 profile id */
  teacher_id?: string | null;
}

interface TeacherRow {
  id: string;
  full_name: string | null;
  email: string | null;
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
  courses?: { id: string; title: string } | { id: string; title: string }[] | null;
}

interface LibraryCourseGroup {
  courseId: string | null;
  courseTitle: string;
  videos: LibraryVideo[];
}

const ENROLLMENT_STATUS_MIGRATION_SQL = `-- profiles에 재원/퇴원 상태 컬럼 추가
alter table public.profiles
  add column if not exists enrollment_status text not null default 'enrolled'
  check (enrollment_status in ('enrolled', 'withdrawn'));

comment on column public.profiles.enrollment_status is 'enrolled: 재원생, withdrawn: 퇴원생';`;

export default function AdminDashboardPage() {
  const { accessToken, userId } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [students, setStudents] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dashboardLoadError, setDashboardLoadError] = useState(false);
  const [addFullName, setAddFullName] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addMessage, setAddMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [assignUserId, setAssignUserId] = useState<string | null>(null);
  const [assignUrl, setAssignUrl] = useState("");
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignMessage, setAssignMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [reportToggleUserId, setReportToggleUserId] = useState<string | null>(null);
  const [reportToggleMessage, setReportToggleMessage] = useState<{ type: "error"; text: string } | null>(
    null
  );

  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [updatingClassId, setUpdatingClassId] = useState<string | null>(null);
  const [enrollmentTab, setEnrollmentTab] = useState<"enrolled" | "withdrawn">("enrolled");
  const [reEnrollUserId, setReEnrollUserId] = useState<string | null>(null);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [migrationRunning, setMigrationRunning] = useState(false);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  const [showAssignFromLibrary, setShowAssignFromLibrary] = useState(false);
  const [libraryGroups, setLibraryGroups] = useState<LibraryCourseGroup[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [assignFromLibraryVideoId, setAssignFromLibraryVideoId] = useState<string | null>(null);
  const [assignPlaylistCourseKey, setAssignPlaylistCourseKey] = useState<string | null>(null);
  const [expandedLibraryCourseKey, setExpandedLibraryCourseKey] = useState<string | null>(null);
  const [librarySearchTitle, setLibrarySearchTitle] = useState("");
  /** 학생 목록 정렬 기준: 기본, 학년별, 반별 */
  const [studentSort, setStudentSort] = useState<"none" | "grade" | "class">("none");
  /** 학생 이름 검색어 */
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  /** 학생 목록 날짜/이름 정렬 (빈 값 = 기존 순서) */
  const [studentListSort, setStudentListSort] = useState<ListSortOption>("");
  /** 목록 탭: 학생 | 강사 */
  const [listTab, setListTab] = useState<"students" | "teachers">("students");
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [addTeacherPassword, setAddTeacherPassword] = useState("");
  const [addTeacherName, setAddTeacherName] = useState("");
  const [addTeacherLoading, setAddTeacherLoading] = useState(false);
  const [addTeacherMessage, setAddTeacherMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState<string | null>(null);
  const [assignTeacherSelectedIds, setAssignTeacherSelectedIds] = useState<Set<string>>(new Set());
  const [assignTeacherSaving, setAssignTeacherSaving] = useState(false);
  const [deleteTeacherId, setDeleteTeacherId] = useState<string | null>(null);
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);
  const [gradeClassStudent, setGradeClassStudent] = useState<StudentManageRow | null>(null);
  const [gradeClassSaving, setGradeClassSaving] = useState(false);
  const [gradeClassSaveError, setGradeClassSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [studentRegisterOpen, setStudentRegisterOpen] = useState(false);
  const [teacherRegisterOpen, setTeacherRegisterOpen] = useState(false);

  function refreshListsAfterMutation(): void {
    invalidateStaffListCachesAfterMutation();
    runStaffListRefreshInBackground(() => load({ force: true, background: true }));
  }

  async function load(opts?: StaffListLoadOptions) {
    if (!supabase || !userId) {
      setLoading(false);
      return;
    }

    const generationAtFetchStart = getAdminDashboardCacheGeneration();
    const peeked = peekAdminDashboardCache(userId);
    const needNetwork = staffListNeedsNetwork(opts, peeked, isAdminDashboardCacheFresh);

    if (!opts?.background) {
      setDashboardLoadError(false);
      if (peeked) {
        setStudents(peeked.students as Profile[]);
        setTeachers(peeked.teachers as TeacherRow[]);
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
    const [bootstrapRes, classesResult] = await Promise.all([
      fetch("/api/admin/dashboard-bootstrap", { headers: authHeaders, cache: "no-store" }),
      fetchAllClasses(supabase, "id, title"),
    ]);

    if (!isAdminDashboardCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }

    if (!bootstrapRes.ok) {
      if (!opts?.background) {
        setDashboardLoadError(true);
        setLoading(false);
      }
      return;
    }

    const bootstrap = (await bootstrapRes.json()) as {
      students?: unknown[];
      teachers?: unknown[];
    };

    const nextStudents = Array.isArray(bootstrap.students) ? (bootstrap.students as Profile[]) : [];
    const nextTeachers = Array.isArray(bootstrap.teachers) ? (bootstrap.teachers as TeacherRow[]) : [];
    const nextClasses = classesResult.error ? [] : ((classesResult.data as ClassRow[]) ?? []);

    if (!isAdminDashboardCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }

    setStudents(nextStudents);
    setTeachers(nextTeachers);
    setClasses(nextClasses);
    setDashboardLoadError(false);
    setLoading(false);

    setAdminDashboardCacheIfCurrent(
      userId,
      {
        students: nextStudents,
        teachers: nextTeachers,
        classes: nextClasses,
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

  const hasDashboardData = students.length > 0 || teachers.length > 0;

  useViewStateRestore({
    userId,
    ui: {
      listTab,
      enrollmentTab,
      studentSearchQuery,
      studentSort,
      studentListSort,
      expandedTeacherId: expandedTeacherId ?? null,
    },
    ready: mounted && !(loading && students.length === 0 && teachers.length === 0) && hasDashboardData,
    applyUi: (ui) => {
      if (ui.listTab === "students" || ui.listTab === "teachers") setListTab(ui.listTab);
      if (ui.enrollmentTab === "enrolled" || ui.enrollmentTab === "withdrawn") {
        setEnrollmentTab(ui.enrollmentTab);
      }
      if (typeof ui.studentSearchQuery === "string") setStudentSearchQuery(ui.studentSearchQuery);
      if (ui.studentSort === "none" || ui.studentSort === "grade" || ui.studentSort === "class") {
        setStudentSort(ui.studentSort);
      }
      if (typeof ui.studentListSort === "string") setStudentListSort(ui.studentListSort as ListSortOption);
      const tid =
        typeof ui.expandedTeacherId === "string" && ui.expandedTeacherId.trim()
          ? ui.expandedTeacherId.trim()
          : null;
      setExpandedTeacherId(tid);
    },
  });

  const enrolledCount = useMemo(
    () => students.filter((s) => (s.enrollment_status ?? "enrolled") === "enrolled").length,
    [students]
  );
  const withdrawnCount = useMemo(
    () => students.filter((s) => (s.enrollment_status ?? "enrolled") === "withdrawn").length,
    [students]
  );

  if (!mounted) return null;

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setAddMessage(null);
    if (!addFullName.trim()) {
      setAddMessage({ type: "error", text: "이름을 입력해 주세요." });
      return;
    }
    if (!addPassword || !isStudentPasswordLongEnough(addPassword)) {
      setAddMessage({ type: "error", text: STUDENT_PASSWORD_MIN_ERROR });
      return;
    }
    setAddLoading(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({ full_name: addFullName.trim(), password: addPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "등록 실패");
      const registeredName = addFullName.trim();
      setAddFullName("");
      setAddPassword("");
      setAddMessage(null);
      setStudentRegisterOpen(false);
      alert(`${registeredName} 학생이 등록되었습니다.`);
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAddMessage({
        type: "error",
        text: err instanceof Error ? err.message : "등록에 실패했습니다.",
      });
    } finally {
      setAddLoading(false);
    }
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    setAddTeacherMessage(null);
    if (!addTeacherPassword || !isStudentPasswordLongEnough(addTeacherPassword)) {
      setAddTeacherMessage({ type: "error", text: STUDENT_PASSWORD_MIN_ERROR });
      return;
    }
    if (!addTeacherName.trim()) {
      setAddTeacherMessage({ type: "error", text: "강사 이름을 입력해 주세요." });
      return;
    }
    setAddTeacherLoading(true);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({
          password: addTeacherPassword,
          full_name: addTeacherName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "강사 등록 실패");
      const teacherName = addTeacherName.trim();
      setAddTeacherPassword("");
      setAddTeacherName("");
      setAddTeacherMessage(null);
      setTeacherRegisterOpen(false);
      alert(`${teacherName} 강사가 등록되었습니다.`);
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAddTeacherMessage({
        type: "error",
        text: err instanceof Error ? err.message : "강사 등록에 실패했습니다.",
      });
    } finally {
      setAddTeacherLoading(false);
    }
  }

  async function handleDeleteTeacher(teacherId: string, teacherName: string) {
    if (!confirm(`"${teacherName}" 강사를 삭제하시겠습니까?\n계정이 삭제되며, 담당 학생의 강사 배정은 해제됩니다.`)) return;
    if (!supabase) return;
    setDeleteTeacherId(teacherId);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({ teacher_id: teacherId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "강사 삭제 실패");
      refreshListsAfterMutation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "강사 삭제에 실패했습니다.");
    } finally {
      setDeleteTeacherId(null);
    }
  }

  async function handleSaveAssignTeacher() {
    if (!assignTeacherId || !supabase) return;
    setAssignTeacherSaving(true);
    try {
      const res = await fetch("/api/admin/students/assign-teacher", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({
          teacherId: assignTeacherId,
          studentIds: Array.from(assignTeacherSelectedIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "저장 실패");
      setAssignTeacherId(null);
      setAssignTeacherSelectedIds(new Set());
      refreshListsAfterMutation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setAssignTeacherSaving(false);
    }
  }

  async function handleAssignVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!assignUserId || !assignUrl.trim() || !supabase) return;
    setAssignMessage(null);
    const videoId = extractYoutubeVideoId(assignUrl);
    if (!videoId) {
      setAssignMessage({ type: "error", text: "유효한 YouTube URL을 입력해 주세요." });
      return;
    }
    setAssignLoading(true);
    try {
      let title = `영상 ${videoId}`;
      try {
        const res = await fetch("/api/youtube-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: assignUrl }),
        });
        const data = await res.json();
        if (res.ok && data.title) {
          title = data.title as string;
        }
      } catch {
        // 실패 시 기본 제목 유지
      }

      const register = await registerOrRestoreStandaloneYoutubeVideo(
        supabase,
        { youtubeVideoId: videoId, title },
        { allowExistingActive: true }
      );
      if (register.status === "rejected") {
        throw new Error(register.message);
      }

      const videoDbId = register.id;
      void requestAdminBackfillVideoDurations(accessToken, [videoDbId]);
      const showStandaloneTabHint =
        register.status === "inserted" || register.status === "restored";
      // 영상별 스킵 방지 기본값 조회 (없으면 true)
      let preventSkip = true;
      try {
        const { data: videoRow, error: videoErr } = await supabase
          .from("videos")
          .select("prevent_skip_default")
          .eq("id", videoDbId)
          .single();
        if (!videoErr && videoRow && typeof (videoRow as any).prevent_skip_default === "boolean") {
          preventSkip = (videoRow as any).prevent_skip_default as boolean;
        }
      } catch {
        // 컬럼이 없거나 조회 실패 시 기본 true 유지
      }

      const { data: inserted, error } = await supabase
        .from("assignments")
        .insert({
          user_id: assignUserId,
          video_id: videoDbId,
          is_completed: false,
          progress_percent: 0,
          last_position: 0,
          is_visible: true,
          is_weekly_assignment: false,
          prevent_skip: preventSkip,
        })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") throw new Error("이미 해당 학생에게 배정된 영상입니다.");
        throw new Error(error.message);
      }
      setAssignMessage({
        type: "success",
        text: showStandaloneTabHint
          ? "영상이 할당되었습니다. 영상 관리 > 등록된 영상 탭에서 확인할 수 있습니다."
          : "영상이 할당되었습니다.",
      });
      setAssignUrl("");
      setAssignUserId(null);
      setShowAssignFromLibrary(false);
      if (accessToken && inserted?.id) {
        revalidateStudentPathsInBackground(accessToken, [inserted.id]);
      }
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAssignMessage({
        type: "error",
        text: err instanceof Error ? err.message : "할당에 실패했습니다.",
      });
    } finally {
      setAssignLoading(false);
    }
  }

  async function loadLibrary() {
    if (!supabase) return;
    setLibraryLoading(true);
    setLibraryGroups([]);
    try {
      const { data, error } = await supabase
        .from("videos")
        .select("id, title, video_id, course_id, sort_order, created_at, courses(id, title, sort_order)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) {
        const { data: fallback, error: err2 } = await supabase
          .from("videos")
          .select("id, title, video_id, course_id, courses(id, title)")
          .is("deleted_at", null)
          .order("created_at", { ascending: false });
        if (err2) throw err2;
        const list = (fallback ?? []) as LibraryVideo[];
        const normalized = list.map((row) => ({
          ...row,
          courses: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses ?? null,
        }));
        const byCourse = new Map<string | null, typeof normalized>();
        for (const v of normalized) {
          const cid = v.course_id ?? null;
          if (!byCourse.has(cid)) byCourse.set(cid, []);
          byCourse.get(cid)!.push(v);
        }
        const groups: LibraryCourseGroup[] = [];
        byCourse.forEach((videos, courseId) => {
          const courseTitle = videos[0]?.courses && !Array.isArray(videos[0].courses) ? (videos[0].courses as { title: string }).title : "기타 동영상";
          groups.push({ courseId, courseTitle, videos });
        });
        groups.sort((a, b) => {
          if (a.courseId == null) return 1;
          if (b.courseId == null) return -1;
          return a.courseTitle.localeCompare(b.courseTitle);
        });
        setLibraryGroups(groups);
        setLibraryLoading(false);
        return;
      }
      const list = (data ?? []) as (LibraryVideo & { sort_order?: number; courses?: { id: string; title: string; sort_order?: number } | null })[];
      const normalized = list.map((row) => ({
        ...row,
        sort_order: row.sort_order ?? 0,
        courses: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses ?? null,
      }));
      const byCourse = new Map<string | null, typeof normalized>();
      for (const v of normalized) {
        const cid = v.course_id ?? null;
        if (!byCourse.has(cid)) byCourse.set(cid, []);
        byCourse.get(cid)!.push(v);
      }
      const groups: LibraryCourseGroup[] = [];
      byCourse.forEach((videos, courseId) => {
        const courseTitle = videos[0]?.courses && !Array.isArray(videos[0].courses) ? (videos[0].courses as { title: string }).title : "기타 동영상";
        const courseSortOrder = (videos[0]?.courses && !Array.isArray(videos[0].courses) ? (videos[0].courses as { sort_order?: number }).sort_order : undefined) ?? 0;
        const sortedVideos = [...videos].sort(
          (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || ((a as any).created_at ?? "").localeCompare((b as any).created_at ?? "")
        );
        groups.push({ courseId, courseTitle, videos: sortedVideos });
      });
      groups.sort((a, b) => {
        if (a.courseId == null) return 1;
        if (b.courseId == null) return -1;
        const aOrder = (a.videos[0]?.courses && !Array.isArray(a.videos[0].courses) ? (a.videos[0].courses as { sort_order?: number }).sort_order : undefined) ?? 0;
        const bOrder = (b.videos[0]?.courses && !Array.isArray(b.videos[0].courses) ? (b.videos[0].courses as { sort_order?: number }).sort_order : undefined) ?? 0;
        return aOrder - bOrder || a.courseTitle.localeCompare(b.courseTitle);
      });
      setLibraryGroups(groups);
    } catch (_) {
      setLibraryGroups([]);
    } finally {
      setLibraryLoading(false);
    }
  }

  async function handleAssignFromLibrary(videoDbId: string) {
    if (!assignUserId || !supabase) return;
    setAssignFromLibraryVideoId(videoDbId);
    setAssignMessage(null);
    try {
      // 영상별 스킵 방지 기본값 조회 (없으면 true)
      let preventSkip = true;
      try {
        const { data: videoRow, error: videoErr } = await supabase
          .from("videos")
          .select("prevent_skip_default")
          .eq("id", videoDbId)
          .single();
        if (!videoErr && videoRow && typeof (videoRow as any).prevent_skip_default === "boolean") {
          preventSkip = (videoRow as any).prevent_skip_default as boolean;
        }
      } catch {
        // ignore
      }

      const { data: inserted, error } = await supabase
        .from("assignments")
        .insert({
          user_id: assignUserId,
          video_id: videoDbId,
          is_completed: false,
          progress_percent: 0,
          last_position: 0,
          is_visible: true,
          is_weekly_assignment: false,
          prevent_skip: preventSkip,
        })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") throw new Error("이미 해당 학생에게 배정된 영상입니다.");
        throw new Error(error.message);
      }
      setAssignMessage({ type: "success", text: "영상이 할당되었습니다." });
      if (accessToken && inserted?.id) {
        revalidateStudentPathsInBackground(accessToken, [inserted.id]);
      }
      refreshListsAfterMutation();
    } catch (err: unknown) {
      setAssignMessage({
        type: "error",
        text: err instanceof Error ? err.message : "할당에 실패했습니다.",
      });
    } finally {
      setAssignFromLibraryVideoId(null);
    }
  }

  /** 재생목록 전체 할당: 해당 목록의 모든 영상을 선택한 학생에게 한 번에 배정 (이미 배정된 건 스킵) */
  async function handleAssignPlaylistToStudent(courseKey: string, videoIds: string[]) {
    if (!assignUserId || !supabase || videoIds.length === 0) return;
    setAssignPlaylistCourseKey(courseKey);
    setAssignMessage(null);
    try {
      let inserted = 0;
      let skipped = 0;
      const newIds: string[] = [];
      for (const videoId of videoIds) {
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

        const { data: row, error } = await supabase
          .from("assignments")
          .insert({
            user_id: assignUserId,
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
        if (error) {
          if (error.code === "23505") skipped += 1;
          else throw new Error(error.message);
        } else {
          inserted += 1;
          if (row?.id) newIds.push(row.id);
        }
      }
      setAssignMessage({
        type: "success",
        text:
          inserted > 0
            ? `${inserted}개를 배정했어요${skipped > 0 ? ` (이미 배정된 ${skipped}개 제외)` : ""}`
            : `새로 배정한 영상은 없어요. 이미 배정된 ${skipped}개였습니다.`,
      });
      if (accessToken && newIds.length > 0) {
        revalidateStudentPathsInBackground(accessToken, newIds);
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

  /** 재원생 → 퇴원 처리 (상태만 변경, 계정 유지) — 한 명만 대상 */
  async function handleWithdraw(userId: string, fullName: string) {
    const targetId = typeof userId === "string" ? userId.trim() : "";
    if (!targetId) return;
    if (!confirm(`"${fullName}" 학생을 퇴원 처리하시겠습니까?\n퇴원생 목록으로 이동하며, 계정과 진도 기록은 유지됩니다.`)) return;
    setDeleteUserId(targetId);
    setDeleteLoading(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({ user_id: targetId, enrollment_status: "withdrawn" }),
      });
      const text = await res.text();
      const data = text ? (JSON.parse(text) as { error?: string }) : {};
      if (!res.ok) {
        const msg = data.error || "퇴원 처리 실패";
        if (typeof msg === "string" && msg.includes("enrollment_status")) {
          setShowMigrationModal(true);
        }
        throw new Error(msg);
      }
      refreshListsAfterMutation();
      // 재원생 탭 유지 → 남은 학생들이 그대로 보이도록 (퇴원생은 퇴원생 탭에서 확인)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "퇴원 처리에 실패했습니다.");
    } finally {
      setDeleteUserId(null);
      setDeleteLoading(false);
    }
  }

  /** 퇴원생 → 재원 복귀 */
  async function handleReEnroll(userId: string) {
    setReEnrollUserId(userId);
    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({ user_id: userId, enrollment_status: "enrolled" }),
      });
      const resText = await res.text();
      const reEnrollData = resText ? (JSON.parse(resText) as { error?: string }) : {};
      if (!res.ok) {
        const data = reEnrollData;
        const msg = data.error || "재원 복귀 실패";
        if (typeof msg === "string" && msg.includes("enrollment_status")) {
          setShowMigrationModal(true);
        }
        throw new Error(msg);
      }
      refreshListsAfterMutation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "재원 복귀에 실패했습니다.");
    } finally {
      setReEnrollUserId(null);
    }
  }

  /** 퇴원생 완전 삭제 (계정·진도 기록 삭제) — 한 명만 대상 */
  async function handleDeleteStudent(userId: string) {
    const targetId = typeof userId === "string" ? userId.trim() : "";
    if (!targetId) return;
    setDeleteUserId(targetId);
    setDeleteLoading(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : "",
        },
        body: JSON.stringify({ user_id: targetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "삭제 실패");
      setDeleteTarget(null);
      refreshListsAfterMutation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    } finally {
      setDeleteUserId(null);
      setDeleteLoading(false);
    }
  }

  function openAssignForStudent(studentId: string) {
    setAssignUserId(studentId);
    setAssignUrl("");
    setAssignMessage(null);
    setShowAssignFromLibrary(true);
    setExpandedLibraryCourseKey(null);
    void loadLibrary();
  }

  function closeAssignModal() {
    setAssignUserId(null);
    setShowAssignFromLibrary(false);
    setAssignMessage(null);
    setAssignUrl("");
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
    const name = student.full_name || student.email || student.id.slice(0, 8);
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
      case "withdraw":
        void handleWithdraw(student.id, name);
        break;
      case "reEnroll":
        void handleReEnroll(student.id);
        break;
      case "delete":
        setDeleteTarget({ id: student.id, name });
        break;
      default:
        break;
    }
  }

  async function handleReportToggle(studentId: string, currentEnabled: boolean) {
    if (!supabase) {
      setReportToggleMessage({ type: "error", text: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." });
      return;
    }
    setReportToggleMessage(null);
    setReportToggleUserId(studentId);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ is_report_enabled: !currentEnabled })
        .eq("id", studentId);
      if (error) {
        setReportToggleMessage({
          type: "error",
          text: error.message || "리포트 설정 변경에 실패했습니다.",
        });
        return;
      }
      refreshListsAfterMutation();
    } finally {
      setReportToggleUserId(null);
    }
  }

  function copyReportLink(token: string) {
    const url = typeof window !== "undefined" ? `${window.location.origin}/report/${token}` : "";
    if (url && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url);
      alert("리포트 링크가 클립보드에 복사되었습니다. 카톡 등으로 학부모에게 보내주세요.");
    } else {
      prompt("아래 링크를 복사하세요.", url);
    }
  }

  async function handleStudentClassChange(
    studentId: string,
    classId: string | null
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!supabase) {
      return { ok: false, message: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." };
    }
    const previousClassId = students.find((s) => s.id === studentId)?.class_id ?? null;
    const nextClassId = classId || null;
    setUpdatingClassId(studentId);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ class_id: nextClassId })
        .eq("id", studentId);
      if (error) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, class_id: previousClassId } : s))
        );
        return { ok: false, message: error.message || "반 변경에 실패했습니다." };
      }
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, class_id: nextClassId } : s))
      );
      void refreshListsAfterMutation();
      return { ok: true };
    } catch {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, class_id: previousClassId } : s))
      );
      return { ok: false, message: "네트워크 오류로 반을 저장하지 못했습니다." };
    } finally {
      setUpdatingClassId(null);
    }
  }

  async function handleStudentGradeChange(
    studentId: string,
    grade: string | null
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!supabase) {
      return { ok: false, message: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요." };
    }
    const previousGrade = students.find((s) => s.id === studentId)?.grade ?? null;
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ grade: grade || null })
        .eq("id", studentId);
      if (error) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, grade: previousGrade } : s))
        );
        return { ok: false, message: error.message || "학년 변경에 실패했습니다." };
      }
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, grade: grade || null } : s))
      );
      return { ok: true };
    } catch {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, grade: previousGrade } : s))
      );
      return { ok: false, message: "네트워크 오류로 학년을 저장하지 못했습니다." };
    }
  }

  const searchLower = studentSearchQuery.trim().toLowerCase();
  const studentsFiltered = students
    .filter((s) => (s.enrollment_status ?? "enrolled") === enrollmentTab)
    .filter(
      (s) =>
        !searchLower ||
        (s.full_name ?? "").toLowerCase().includes(searchLower) ||
        (s.email ?? "").toLowerCase().includes(searchLower)
    );

  const gradeOrder = ["중1", "중2", "중3", "고1", "고2", "고3"] as const;
  const gradeRank: Record<string, number> = gradeOrder.reduce(
    (acc, g, idx) => ({ ...acc, [g]: idx }),
    {} as Record<string, number>
  );

  const getClassTitle = (classId: string | null) => {
    if (!classId) return "";
    const found = classes.find((c) => c.id === classId);
    return found?.title ?? "";
  };

  const studentsSorted = [...studentsFiltered].sort((a, b) => {
    if (studentSort === "grade") {
      const ra = gradeRank[a.grade ?? ""] ?? 999;
      const rb = gradeRank[b.grade ?? ""] ?? 999;
      if (ra !== rb) return ra - rb;
      return (a.full_name ?? "").localeCompare(b.full_name ?? "");
    }
    if (studentSort === "class") {
      const ca = getClassTitle(a.class_id);
      const cb = getClassTitle(b.class_id);
      if (ca !== cb) return ca.localeCompare(cb);
      return (a.full_name ?? "").localeCompare(b.full_name ?? "");
    }
    return 0;
  });

  const studentsDisplay = sortArray(
    studentsSorted,
    studentListSort,
    (s) => s.full_name ?? s.email ?? "",
    (s) => (s as { created_at?: string | null }).created_at
  );

  if (dashboardLoadError && students.length === 0 && teachers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <p className="text-slate-700 dark:text-slate-300">목록을 불러오지 못했어요.</p>
        <button
          type="button"
          onClick={() => void load()}
          className="btn primary sm"
        >
          다시 시도
        </button>
      </div>
    );
  }

  const listInitialLoading = loading && students.length === 0 && teachers.length === 0;

  if (!supabase) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const getTeacherName = (teacherId: string | null | undefined) => {
    if (!teacherId) return null;
    return teachers.find((t) => t.id === teacherId)?.full_name ?? null;
  };

  const countsReady = !loading || students.length > 0 || teachers.length > 0;
  const heroSummary =
    !countsReady
      ? null
      : listTab === "teachers"
        ? `강사 ${teachers.length}명`
        : `재원생 ${enrolledCount}명 · 퇴원생 ${withdrawnCount}명`;

  return (
    <div className="staff-page-stack">
      <div className="staff-page-hero-wrap">
        <StaffPageHero
          title="학생"
          summary={heroSummary}
          actionLabel={listTab === "teachers" ? "강사 등록" : "학생 등록"}
          onAction={() =>
            listTab === "teachers" ? setTeacherRegisterOpen(true) : setStudentRegisterOpen(true)
          }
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
        labelledBy="admin-student-register-title"
      >
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 id="admin-student-register-title" className="stu-modal-h">
            학생 등록
          </h2>
          <form onSubmit={handleAddStudent} className="mt-4 grid gap-4">
            <label className="field">
              <span>이름</span>
              <input
                type="text"
                value={addFullName}
                onChange={(e) => setAddFullName(e.target.value)}
                placeholder="홍길동"
                className="control w-full"
                disabled={addLoading}
              />
            </label>
            <label className="field">
              <span>비밀번호 (학생 로그인용)</span>
              <input
                type="password"
                value={addPassword}
                onChange={(e) => setAddPassword(e.target.value)}
                placeholder="6자 이상"
                minLength={6}
                className="control w-full"
                disabled={addLoading}
              />
            </label>
            {addMessage?.type === "error" ? (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                {addMessage.text}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn ghost sm"
                disabled={addLoading}
                onClick={() => {
                  setStudentRegisterOpen(false);
                  setAddMessage(null);
                }}
              >
                취소
              </button>
              <button type="submit" disabled={addLoading} className="btn primary sm">
                {addLoading ? "등록 중..." : "학생 등록"}
              </button>
            </div>
          </form>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            퇴원/재원 버튼이 안 되면{" "}
            <button
              type="button"
              onClick={() => setShowMigrationModal(true)}
              className="text-[var(--brand-text)] underline hover:opacity-80"
            >
              enrollment_status 컬럼 추가 안내
            </button>
          </p>
        </div>
      </Modal>

      <Modal
        open={teacherRegisterOpen}
        onClose={() => {
          if (!addTeacherLoading) {
            setTeacherRegisterOpen(false);
            setAddTeacherMessage(null);
          }
        }}
        dismissDisabled={addTeacherLoading}
        labelledBy="admin-teacher-register-title"
      >
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 id="admin-teacher-register-title" className="stu-modal-h">
            강사 등록
          </h2>
          <form onSubmit={handleAddTeacher} className="mt-4 flex flex-wrap items-end gap-4">
            <div className="field min-w-[160px]">
              <span>초기 비밀번호</span>
              <input
                type="password"
                value={addTeacherPassword}
                onChange={(e) => setAddTeacherPassword(e.target.value)}
                placeholder="6자 이상"
                minLength={6}
                className="control w-full"
                disabled={addTeacherLoading}
              />
            </div>
            <div className="field min-w-[160px]">
              <span>강사 이름</span>
              <input
                type="text"
                value={addTeacherName}
                onChange={(e) => setAddTeacherName(e.target.value)}
                placeholder="홍길동"
                className="control w-full"
                disabled={addTeacherLoading}
              />
            </div>
            {addTeacherMessage?.type === "error" ? (
              <span className="w-full text-sm text-red-600 dark:text-red-400">{addTeacherMessage.text}</span>
            ) : null}
            <div className="flex w-full flex-wrap gap-2">
              <button
                type="button"
                className="btn ghost sm"
                disabled={addTeacherLoading}
                onClick={() => {
                  setTeacherRegisterOpen(false);
                  setAddTeacherMessage(null);
                }}
              >
                취소
              </button>
              <button type="submit" disabled={addTeacherLoading} className="btn primary sm">
                {addTeacherLoading ? "등록 중..." : "강사 등록"}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {listTab === "students" && (
      <>
      {/* enrollment_status 마이그레이션 안내 모달 */}
      <Modal open={showMigrationModal} closeOnBackdrop={false}>
          <div className="stu-assign-modal stu-assign-modal-lg">
            <h3 className="stu-modal-h">
              퇴원/재원 기능 사용을 위한 설정
            </h3>
            <p className="stu-modal-sub">
              Supabase 대시보드 → <strong>SQL Editor</strong> → 새 쿼리에서 아래 SQL을 붙여넣고 <strong>Run</strong>을 눌러 주세요. 한 번만 실행하면 됩니다.
            </p>
            <pre className="stu-modal-pre">
              {ENROLLMENT_STATUS_MIGRATION_SQL}
            </pre>
            {migrationError && (
              <p className="mb-3 text-sm text-red-600 dark:text-red-400">{migrationError}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={migrationRunning}
                onClick={async () => {
                  setMigrationError(null);
                  setMigrationRunning(true);
                  try {
                    const res = await fetch("/api/admin/migration/enrollment-status", {
                      method: "POST",
                      headers: {
                        Authorization: accessToken ? `Bearer ${accessToken}` : "",
                      },
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setMigrationError(data.error || "실행 실패");
                      if (data.sql) navigator.clipboard?.writeText(data.sql);
                      return;
                    }
                    setShowMigrationModal(false);
                    refreshListsAfterMutation();
                    alert("enrollment_status 컬럼이 추가되었습니다. 퇴원/재원 기능을 사용할 수 있습니다.");
                  } catch (e) {
                    setMigrationError(e instanceof Error ? e.message : "실행 중 오류가 발생했습니다.");
                  } finally {
                    setMigrationRunning(false);
                  }
                }}
                className="btn primary sm"
              >
                {migrationRunning ? "실행 중…" : "앱에서 실행 (DATABASE_URL 설정 시)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMigrationError(null);
                  navigator.clipboard?.writeText(ENROLLMENT_STATUS_MIGRATION_SQL);
                  alert("SQL이 클립보드에 복사되었습니다. Supabase SQL Editor에 붙여넣고 실행하세요.");
                }}
                className="btn primary sm"
              >
                SQL 복사
              </button>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="btn ghost sm"
              >
                Supabase 대시보드 (프로젝트 → SQL Editor)
              </a>
              <button
                type="button"
                onClick={() => {
                  setShowMigrationModal(false);
                  setMigrationError(null);
                }}
                className="btn ghost sm"
              >
                닫기
              </button>
            </div>
          </div>
      </Modal>

      <section className="panel stu-panel">
        <div className="staff-home-list-tabs">
          <div className="seg" role="group" aria-label="목록">
            <button
              type="button"
              aria-pressed={listTab === "students"}
              onClick={() => setListTab("students")}
            >
              학생 ({students.length})
            </button>
            <button
              type="button"
              aria-pressed={false}
              onClick={() => setListTab("teachers")}
            >
              강사 ({teachers.length})
            </button>
          </div>
        </div>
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
          <div className="seg" role="group" aria-label="재원 상태">
            <button
              type="button"
              aria-pressed={enrollmentTab === "enrolled"}
              onClick={() => setEnrollmentTab("enrolled")}
            >
              재원생 ({enrolledCount})
            </button>
            <button
              type="button"
              aria-pressed={enrollmentTab === "withdrawn"}
              onClick={() => setEnrollmentTab("withdrawn")}
            >
              퇴원생 ({withdrawnCount})
            </button>
          </div>
          <div className="stu-toolbar-sort">
            <div className="seg" role="group" aria-label="학생 정렬 기준">
              <button
                type="button"
                aria-pressed={studentSort === "grade"}
                onClick={() => setStudentSort("grade")}
              >
                학년별
              </button>
              <button
                type="button"
                aria-pressed={studentSort === "class"}
                onClick={() => setStudentSort("class")}
              >
                반별
              </button>
            </div>
            <ListSortDropdown value={studentListSort} onChange={setStudentListSort} />
          </div>
        </div>
        {reportToggleMessage && (
          <p className="px-4 pb-2 text-sm text-red-600 dark:text-red-400 md:px-5" role="alert">
            {reportToggleMessage.text}
          </p>
        )}
        {listInitialLoading ? (
          <StaffListSkeleton />
        ) : (
          <StudentManageList
            students={studentsDisplay}
            enrollmentTab={enrollmentTab}
            variant="admin"
            getClassTitle={(id) => (id ? getClassTitle(id) : "")}
            getTeacherName={(id) => getTeacherName(id)}
            reportToggleUserId={reportToggleUserId}
            onReportToggle={handleReportToggle}
            onMenuAction={handleStudentMenuAction}
            actionLoadingId={
              deleteLoading ? deleteUserId : reEnrollUserId != null ? reEnrollUserId : null
            }
            emptyMessage={
              studentSearchQuery.trim()
                ? "검색 결과가 없습니다. 다른 이름으로 검색해 보세요."
                : enrollmentTab === "enrolled"
                  ? "재원생이 없습니다. 위에서 학생을 등록해 주세요."
                  : "퇴원생이 없습니다."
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
        showUrlForm
        assignUrl={assignUrl}
        onAssignUrlChange={setAssignUrl}
        onSubmitUrl={handleAssignVideo}
        assignLoading={assignLoading}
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

      <StudentDeleteModal
        open={deleteTarget != null}
        studentName={deleteTarget?.name ?? ""}
        loading={deleteLoading}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDeleteStudent(deleteTarget.id);
        }}
      />
      </>
      )}

      {listTab === "teachers" && (
        <>
          <section className="panel stu-panel">
            <div className="staff-home-list-tabs">
              <div className="seg" role="group" aria-label="목록">
                <button
                  type="button"
                  aria-pressed={false}
                  onClick={() => setListTab("students")}
                >
                  학생 ({students.length})
                </button>
                <button
                  type="button"
                  aria-pressed
                  onClick={() => setListTab("teachers")}
                >
                  강사 ({teachers.length})
                </button>
              </div>
            </div>
            <div className="panel-list-rows">
              {listInitialLoading ? (
                <StaffListSkeleton rows={4} />
              ) : teachers.length === 0 ? (
                <div className="staff-panel-empty">등록된 강사가 없습니다.</div>
              ) : (
                teachers.map((t) => {
                  const assignedStudents = students.filter((s) => s.teacher_id === t.id);
                  const isExpanded = expandedTeacherId === t.id;
                  return (
                    <div key={t.id} className="px-6 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <span className="staff-teacher-row-name">
                          {t.full_name || t.email || t.id.slice(0, 8)}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedTeacherId(isExpanded ? null : t.id);
                            }}
                            className="btn ghost sm"
                          >
                            {isExpanded ? "할당된 학생 접기" : `할당된 학생 (${assignedStudents.length}명)`}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTeacherId(t.id);
                              setAssignTeacherSelectedIds(new Set(students.filter((s) => s.teacher_id === t.id).map((s) => s.id)));
                            }}
                            className="btn ghost sm"
                          >
                            학생 할당
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacher(t.id, t.full_name || t.email || "이 강사")}
                            disabled={deleteTeacherId !== null}
                            className="btn danger sm"
                          >
                            {deleteTeacherId === t.id ? "삭제 중..." : "삭제"}
                          </button>
                        </div>
                      </div>
                      {isExpanded && (
                        <div className="staff-teacher-expand">
                          {assignedStudents.length === 0 ? (
                            <p className="staff-cls-expand-muted">현재 이 강사에게 할당된 학생이 없습니다.</p>
                          ) : (
                            <ul className="staff-teacher-chips">
                              {assignedStudents.map((s) => (
                                <li key={s.id}>
                                  <span className="chip">
                                    {s.full_name || s.email || s.id.slice(0, 8)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </>
      )}

      {/* 강사별 학생 할당 모달 */}
      <Modal open={assignTeacherId != null} closeOnBackdrop={false}>
          <div className="stu-assign-modal stu-assign-modal-md">
            <h3 className="stu-modal-h">학생 할당</h3>
            <p className="stu-modal-sub">
              담당할 학생을 선택하세요. (재원생만 표시)
            </p>
            <ul className="stu-modal-pick-list mb-4">
              {students
                .filter((s) => (s.enrollment_status ?? "enrolled") === "enrolled")
                .map((s) => (
                  <li key={s.id}>
                    <label htmlFor={`assign-${s.id}`} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      id={`assign-${s.id}`}
                      checked={assignTeacherSelectedIds.has(s.id)}
                      onChange={(e) => {
                        setAssignTeacherSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(s.id);
                          else next.delete(s.id);
                          return next;
                        });
                      }}
                      className="check"
                    />
                      {s.full_name || s.email || s.id.slice(0, 8)}
                    </label>
                  </li>
                ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setAssignTeacherId(null); setAssignTeacherSelectedIds(new Set()); }}
                className="btn ghost sm"
              >
                취소
              </button>
              <button
                type="button"
                disabled={assignTeacherSaving}
                onClick={handleSaveAssignTeacher}
                className="btn primary sm"
              >
                {assignTeacherSaving ? "저장 중..." : "저장"}
              </button>
            </div>
          </div>
      </Modal>

    </div>
  );
}
