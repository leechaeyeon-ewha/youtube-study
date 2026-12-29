"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { extractYoutubeVideoId, getThumbnailUrl } from "@/lib/youtube";
import { revalidateStudentPathsInBackground } from "@/lib/revalidateStudentClient";
import type { Video } from "@/lib/types";
import LoadingSpinner from "@/components/LoadingSpinner";
import ListSortDropdown from "@/components/ListSortDropdown";
import Modal from "@/components/Modal";
import { earliestCreatedAt, sortArray, type ListSortOption } from "@/lib/listSort";

interface VideoWithCourse extends Video {
  sort_order?: number;
  courses: { id: string; title: string; sort_order?: number } | null;
}

interface CourseGroup {
  courseId: string | null;
  courseTitle: string;
  courseSortOrder: number;
  videos: VideoWithCourse[];
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  class_id: string | null;
}

interface ClassRow {
  id: string;
  title: string;
}

import {
  clearAdminVideosCache,
  getAdminVideosCache,
  getAdminVideosCacheGeneration,
  isAdminVideosCacheGenerationCurrent,
  setAdminVideosCacheIfCurrent,
} from "@/lib/pageWarmup/adminVideos";
import { fetchAllVideosAdminFull } from "@/lib/supabasePaginatedFetch";
import {
  attachYoutubeVideoToCourse,
  deletedAtNow,
  hidePlaylistWithVideos,
  registerOrRestoreStandaloneYoutubeVideo,
  softHideVideos,
  syncCourseHiddenIfNoActiveVideos,
} from "@/lib/videoCourseLifecycle";
import {
  AssignmentCompletionBadge,
  progressPercentClass,
} from "@/components/AssignmentCompletionDisplay";

export default function AdminVideosPage() {
  const { accessToken } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [courseGroups, setCourseGroups] = useState<CourseGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [urlInput, setUrlInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [playlistUrl, setPlaylistUrl] = useState("");
  const [playlistCourseTitle, setPlaylistCourseTitle] = useState("");
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [playlistMessage, setPlaylistMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"playlist" | "single">("playlist");
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [students, setStudents] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [assignTarget, setAssignTarget] = useState<"student" | "class">("class");
  const [assignStudentIds, setAssignStudentIds] = useState<string[]>([]);
  const [assignClassId, setAssignClassId] = useState("");
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignMessage, setAssignMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [assignPriority, setAssignPriority] = useState(false);
  const [assignStudentSearch, setAssignStudentSearch] = useState("");

  const [settingsTarget, setSettingsTarget] = useState<"all" | "class" | "student">("all");
  const [settingsClassId, setSettingsClassId] = useState("");
  const [settingsStudentIds, setSettingsStudentIds] = useState<string[]>([]);
  const [settingsStudentSearch, setSettingsStudentSearch] = useState("");
  const [settingsVisible, setSettingsVisible] = useState<boolean | null>(null);
  const [settingsWeekly, setSettingsWeekly] = useState<boolean | null>(null);
  const [settingsPreventSkip, setSettingsPreventSkip] = useState<boolean | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [bulkMessage, setBulkMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [videoSearchTitle, setVideoSearchTitle] = useState("");
  const [reorderLoading, setReorderLoading] = useState<string | null>(null);
  const [refreshTitlesLoading, setRefreshTitlesLoading] = useState(false);
  const [refreshTitlesMessage, setRefreshTitlesMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [videoDetailModal, setVideoDetailModal] = useState<{ id: string; title: string } | null>(null);
  const [assignmentDetailList, setAssignmentDetailList] = useState<
    {
      user_id: string;
      full_name: string | null;
      email: string | null;
      is_completed: boolean;
      manual_completed_at: string | null;
      progress_percent: number;
      last_watched_at: string | null;
    }[]
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [courseAssigneesModal, setCourseAssigneesModal] = useState<{ title: string } | null>(null);
  const [courseAssigneeList, setCourseAssigneeList] = useState<{ user_id: string; full_name: string | null; email: string | null }[]>([]);
  const [courseAssigneesLoading, setCourseAssigneesLoading] = useState(false);
  const [addVideoToCourseModal, setAddVideoToCourseModal] = useState<{ courseId: string; courseTitle: string; videos: VideoWithCourse[] } | null>(null);
  const [addVideoToCourseUrl, setAddVideoToCourseUrl] = useState("");
  const [addVideoToCourseTitle, setAddVideoToCourseTitle] = useState("");
  const [addVideoToCourseLoading, setAddVideoToCourseLoading] = useState(false);
  const [addVideoToCourseMessage, setAddVideoToCourseMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [preventSkipToggleVideoId, setPreventSkipToggleVideoId] = useState<string | null>(null);
  const [preventSkipToggleCourseKey, setPreventSkipToggleCourseKey] = useState<string | null>(null);
  const [playlistListSort, setPlaylistListSort] = useState<ListSortOption>("");
  const [singleVideoListSort, setSingleVideoListSort] = useState<ListSortOption>("");
  const [playlistVideoListSort, setPlaylistVideoListSort] = useState<ListSortOption>("");

  function buildCourseGroupsFromVideos(list: VideoWithCourse[]): CourseGroup[] {
    const normalized = list.map((row) => ({
      ...row,
      sort_order: row.sort_order ?? 0,
      courses: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses ?? null,
    }));
    const byCourse = new Map<string | null, VideoWithCourse[]>();
    for (const v of normalized) {
      const cid = v.course_id ?? null;
      if (!byCourse.has(cid)) byCourse.set(cid, []);
      byCourse.get(cid)!.push(v);
    }
    const groups: CourseGroup[] = [];
    byCourse.forEach((videos, courseId) => {
      const courseTitle = videos[0]?.courses?.title ?? "기타 영상";
      const courseSortOrder = videos[0]?.courses?.sort_order ?? 0;
      const sortedVideos = [...videos].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || (a.created_at ?? "").localeCompare(b.created_at ?? "")
      );
      groups.push({ courseId, courseTitle, courseSortOrder, videos: sortedVideos });
    });
    groups.sort((a, b) => {
      if (a.courseId == null) return 1;
      if (b.courseId == null) return -1;
      return a.courseSortOrder - b.courseSortOrder || a.courseTitle.localeCompare(b.courseTitle);
    });
    return groups;
  }

  async function loadVideos(opts?: { force?: boolean; retry?: boolean }) {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const now = Date.now();
    if (!opts?.force) {
      const cached = getAdminVideosCache(now);
      if (cached) {
        setCourseGroups(cached.courseGroups as CourseGroup[]);
        setLoading(false);
        return;
      }
    }

    const generationAtFetchStart = getAdminVideosCacheGeneration();
    setLoading(true);
    let data: VideoWithCourse[] | null = null;
    let error: { message: string } | null = null;
    const { data: fetched, error: fetchError } = await fetchAllVideosAdminFull(supabase);
    if (fetchError) {
      error = { message: fetchError };
    } else {
      data = fetched as VideoWithCourse[];
    }

    if (!isAdminVideosCacheGenerationCurrent(generationAtFetchStart)) {
      setLoading(false);
      if (opts?.force && !opts?.retry) {
        await loadVideos({ force: true, retry: true });
      }
      return;
    }

    if (!error && data && data.length >= 0) {
      const groups = buildCourseGroupsFromVideos(data);
      setCourseGroups(groups);
      setAdminVideosCacheIfCurrent({ courseGroups: groups }, generationAtFetchStart);
    }
    setLoading(false);
  }

  async function loadStudentsAndClasses() {
    if (!supabase) return;
    const authHeaders: Record<string, string> = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    const [studentsRes, classesRes] = await Promise.all([
      fetch("/api/admin/students", { headers: authHeaders }).then((r) => (r.ok ? r.json() : [])),
      supabase.from("classes").select("id, title").order("title"),
    ]);
    setStudents(Array.isArray(studentsRes) ? studentsRes : []);
    if (!classesRes.error && classesRes.data) setClasses(classesRes.data as ClassRow[]);
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    loadVideos({ force: true });
  }, []);

  useEffect(() => {
    if (assignModalOpen || settingsModalOpen) loadStudentsAndClasses();
  }, [assignModalOpen, settingsModalOpen]);

  if (!mounted) return null;

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  if (!supabase) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const allVideos = courseGroups.flatMap((g) => g.videos);
  const playlistGroups = courseGroups.filter((g) => g.courseId !== null);
  const fullySelectedPlaylists = getFullySelectedPlaylistsFromGroups(playlistGroups);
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

  const displayPlaylistGroupsBase = filteredPlaylistGroups.map((g) => ({
    ...g,
    videos: sortArray(g.videos, playlistVideoListSort, (v) => v.title, (v) => v.created_at),
  }));
  const displayPlaylistGroups = sortArray(
    displayPlaylistGroupsBase,
    playlistListSort,
    (g) => g.courseTitle,
    (g) => earliestCreatedAt(g.videos.map((v) => v.created_at))
  );
  const displayStandaloneVideos = sortArray(
    filteredStandaloneVideos,
    singleVideoListSort,
    (v) => v.title,
    (v) => v.created_at
  );
  const displayedVideos =
    activeTab === "playlist" ? displayPlaylistGroups.flatMap((g) => g.videos) : displayStandaloneVideos;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const videoId = extractYoutubeVideoId(urlInput);
    if (!videoId) {
      setMessage({ type: "error", text: "유효한 YouTube URL을 입력해 주세요." });
      return;
    }
    let title = titleInput.trim();
    if (!title) {
      try {
        const res = await fetch("/api/youtube-title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: urlInput }) });
        const data = await res.json();
        if (res.ok && data.title) title = data.title as string;
        else title = `영상 ${videoId}`;
      } catch {
        title = `영상 ${videoId}`;
      }
    }
    if (!supabase) return;
    setSubmitLoading(true);
    const result = await registerOrRestoreStandaloneYoutubeVideo(supabase, {
      youtubeVideoId: videoId,
      title,
    });
    if (result.status === "rejected") {
      setMessage({ type: "error", text: result.message });
      setSubmitLoading(false);
      return;
    }
    setMessage({
      type: "success",
      text: result.status === "restored" ? "숨겨 두었던 영상을 복구해 등록했습니다." : "영상이 등록되었습니다.",
    });
    setUrlInput("");
    setTitleInput("");
    setSubmitLoading(false);
    clearAdminVideosCache();
    await loadVideos({ force: true });
  }

  async function handleImportPlaylist(e: React.FormEvent) {
    e.preventDefault();
    setPlaylistMessage(null);
    if (!playlistUrl.trim()) {
      setPlaylistMessage({ type: "error", text: "재생목록 URL을 입력해 주세요." });
      return;
    }
    setPlaylistLoading(true);
    try {
      const res = await fetch("/api/admin/import-playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: accessToken ? `Bearer ${accessToken}` : "" },
        body: JSON.stringify({ playlist_url: playlistUrl.trim(), course_title: playlistCourseTitle.trim() || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; courseTitle?: string; added?: number; skipped?: number; total?: number };
      if (!res.ok) throw new Error(data?.error || `서버 오류 (${res.status}). Vercel 환경 변수 YOUTUBE_API_KEY, SUPABASE_SERVICE_ROLE_KEY 확인 후 재배포해 주세요.`);
      setPlaylistMessage({ type: "success", text: `강좌 "${data.courseTitle}" 생성 완료. 새로 등록 ${data.added}개, 기존 영상 연결 ${data.skipped}개 (총 ${data.total}개)` });
      setPlaylistUrl("");
      setPlaylistCourseTitle("");
      clearAdminVideosCache();
      await loadVideos({ force: true });
    } catch (err: unknown) {
      setPlaylistMessage({ type: "error", text: err instanceof Error ? err.message : "재생목록 등록에 실패했습니다." });
    } finally {
      setPlaylistLoading(false);
    }
  }

  async function handleRefreshAllTitles() {
    setRefreshTitlesMessage(null);
    setRefreshTitlesLoading(true);
    try {
      const res = await fetch("/api/admin/refresh-video-titles", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: accessToken ? `Bearer ${accessToken}` : "" },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; updated?: number; total?: number };
      if (!res.ok) {
        setRefreshTitlesMessage({ type: "error", text: data?.error ?? `요청 실패 (${res.status})` });
        return;
      }
      setRefreshTitlesMessage({ type: "success", text: data?.message ?? `${data.updated ?? 0}개 제목을 업데이트했습니다.` });
      clearAdminVideosCache();
      await loadVideos({ force: true });
    } catch (err: unknown) {
      setRefreshTitlesMessage({ type: "error", text: err instanceof Error ? err.message : "제목 일괄 업데이트에 실패했습니다." });
    } finally {
      setRefreshTitlesLoading(false);
    }
  }

  async function openVideoDetailModal(videoId: string, title: string) {
    setVideoDetailModal({ id: videoId, title });
    setAssignmentDetailList([]);
    setDetailLoading(true);
    try {
      const { data, error } = await supabase
        .from("assignments")
        .select(
          "user_id, is_completed, manual_completed_at, progress_percent, last_watched_at, profiles(full_name, email)"
        )
        .eq("video_id", videoId)
        .order("last_watched_at", { ascending: false });
      if (error) throw error;
      const rows = ((data ?? []) as {
        user_id: string;
        is_completed: boolean;
        manual_completed_at: string | null;
        progress_percent: number;
        last_watched_at: string | null;
        profiles: { full_name: string | null; email: string | null } | { full_name: string | null; email: string | null }[] | null;
      }[]).map((row) => {
        const p = Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles;
        return {
          user_id: row.user_id,
          full_name: p?.full_name ?? null,
          email: p?.email ?? null,
          is_completed: row.is_completed === true,
          manual_completed_at: row.manual_completed_at ?? null,
          progress_percent: Number(row.progress_percent) ?? 0,
          last_watched_at: row.last_watched_at ?? null,
        };
      });
      setAssignmentDetailList(rows);
    } catch (_err: unknown) {
      alert("배정자 목록을 불러오지 못했습니다.");
      setAssignmentDetailList([]);
    } finally {
      setDetailLoading(false);
    }
  }

  async function openCourseAssigneesModal(courseTitle: string, videoIds: string[]) {
    setCourseAssigneesModal({ title: courseTitle });
    setCourseAssigneeList([]);
    setCourseAssigneesLoading(true);
    try {
      if (!supabase || videoIds.length === 0) {
        setCourseAssigneeList([]);
        return;
      }
      const { data, error } = await supabase
        .from("assignments")
        .select("user_id, profiles(full_name, email)")
        .in("video_id", videoIds);
      if (error) throw error;
      const byUser = new Map<string, { user_id: string; full_name: string | null; email: string | null }>();
      for (const row of (data ?? []) as { user_id: string; profiles: { full_name: string | null; email: string | null } | { full_name: string | null; email: string | null }[] | null }[]) {
        const p = Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles;
        if (!byUser.has(row.user_id)) {
          byUser.set(row.user_id, {
            user_id: row.user_id,
            full_name: p?.full_name ?? null,
            email: p?.email ?? null,
          });
        }
      }
      const list = Array.from(byUser.values()).sort((a, b) =>
        (a.full_name || a.email || a.user_id).localeCompare(b.full_name || b.email || b.user_id, "ko")
      );
      setCourseAssigneeList(list);
    } catch (_err: unknown) {
      alert("배정자 목록을 불러오지 못했습니다.");
      setCourseAssigneeList([]);
    } finally {
      setCourseAssigneesLoading(false);
    }
  }

  function openAddVideoToCourseModal(courseId: string, courseTitle: string, videos: VideoWithCourse[]) {
    setAddVideoToCourseModal({ courseId, courseTitle, videos });
    setAddVideoToCourseUrl("");
    setAddVideoToCourseTitle("");
    setAddVideoToCourseMessage(null);
  }

  async function handleAddVideoToCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!addVideoToCourseModal || !supabase) return;
    setAddVideoToCourseMessage(null);
    const { courseId, courseTitle, videos: courseVideos } = addVideoToCourseModal;
    const videoId = extractYoutubeVideoId(addVideoToCourseUrl);
    if (!videoId) {
      setAddVideoToCourseMessage({ type: "error", text: "유효한 YouTube URL을 입력해 주세요." });
      return;
    }
    if (courseVideos.some((v) => v.video_id === videoId)) {
      setAddVideoToCourseMessage({ type: "error", text: "이미 이 재생목록에 포함된 영상입니다." });
      return;
    }
    setAddVideoToCourseLoading(true);
    try {
      const maxSort = courseVideos.reduce((max, v) => Math.max(max, v.sort_order ?? 0), -1);
      const nextSortOrder = maxSort + 1;

      let title = addVideoToCourseTitle.trim();
      if (!title) {
        try {
          const res = await fetch("/api/youtube-title", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: addVideoToCourseUrl }),
          });
          const data = await res.json();
          if (res.ok && data.title) title = data.title as string;
          else title = `영상 ${videoId}`;
        } catch {
          title = `영상 ${videoId}`;
        }
      }

      const attach = await attachYoutubeVideoToCourse(supabase, {
        youtubeVideoId: videoId,
        title,
        courseId,
        sortOrder: nextSortOrder,
      });
      if (attach.status === "rejected") {
        setAddVideoToCourseMessage({ type: "error", text: attach.message });
        return;
      }
      if (attach.status === "skipped_same_course") {
        setAddVideoToCourseMessage({ type: "error", text: "이미 이 재생목록에 포함된 영상입니다." });
        return;
      }

      setAddVideoToCourseMessage({ type: "success", text: `"${courseTitle}" 재생목록에 영상이 추가되었습니다.` });
      clearAdminVideosCache();
      await loadVideos({ force: true });
      setAddVideoToCourseModal(null);
    } catch (err: unknown) {
      setAddVideoToCourseMessage({
        type: "error",
        text: err instanceof Error ? err.message : "영상 추가에 실패했습니다.",
      });
    } finally {
      setAddVideoToCourseLoading(false);
    }
  }

  async function revalidateAssignmentsForVideoIds(videoIds: string[]) {
    if (!accessToken || !supabase || videoIds.length === 0) return;
    const { data } = await supabase.from("assignments").select("id").in("video_id", videoIds);
    const assignmentIds = ((data ?? []) as { id: string }[]).map((r) => r.id);
    if (assignmentIds.length > 0) {
      revalidateStudentPathsInBackground(accessToken, assignmentIds);
    }
  }

  async function executeHideVideo(id: string): Promise<{ ok: boolean; message: string }> {
    if (!supabase) return { ok: false, message: "연결되지 않았습니다." };
    const at = deletedAtNow();
    const { data: row } = await supabase.from("videos").select("course_id").eq("id", id).maybeSingle();
    const hidden = await softHideVideos(supabase, { videoId: id }, at);
    if (!hidden.ok) return { ok: false, message: hidden.message };
    await syncCourseHiddenIfNoActiveVideos(supabase, row?.course_id ?? null, at);
    await revalidateAssignmentsForVideoIds(hidden.ids);
    return { ok: true, message: "영상을 목록에서 숨겼습니다. 배정과 시청 기록은 유지됩니다." };
  }

  function confirmHideVideo(id: string) {
    if (!confirm("이 영상을 목록에서 숨길까요?\n학생 배정과 시청 기록은 유지됩니다.")) return;
    void (async () => {
      const result = await executeHideVideo(id);
      if (!result.ok) {
        alert(result.message);
        return;
      }
      setSelectedVideoIds((prev) => prev.filter((x) => x !== id));
      clearAdminVideosCache();
      await loadVideos({ force: true });
    })();
  }

  async function executeBulkHideVideos(ids: string[]): Promise<{ ok: boolean; message: string }> {
    if (!supabase || ids.length === 0) return { ok: false, message: "선택된 영상이 없습니다." };
    const at = deletedAtNow();
    const { data: rows } = await supabase.from("videos").select("id, course_id").in("id", ids);
    const hidden = await softHideVideos(supabase, { videoIds: ids }, at);
    if (!hidden.ok) return { ok: false, message: hidden.message };
    const courseIds = [
      ...new Set(
        ((rows ?? []) as { course_id: string | null }[])
          .map((r) => r.course_id)
          .filter((c): c is string => c != null)
      ),
    ];
    for (const courseId of courseIds) {
      await syncCourseHiddenIfNoActiveVideos(supabase, courseId, at);
    }
    await revalidateAssignmentsForVideoIds(hidden.ids);
    return {
      ok: true,
      message: `선택한 ${ids.length}개 영상을 숨겼습니다. 배정과 시청 기록은 유지됩니다.`,
    };
  }

  function confirmBulkHideVideos() {
    if (selectedVideoIds.length === 0) return;
    if (
      !confirm(
        `선택한 ${selectedVideoIds.length}개 영상을 목록에서 숨길까요?\n학생 배정과 시청 기록은 유지됩니다.`
      )
    ) {
      return;
    }
    void (async () => {
      setDeleteLoading(true);
      setBulkMessage(null);
      try {
        const ids = [...selectedVideoIds];
        const result = await executeBulkHideVideos(ids);
        if (!result.ok) {
          setBulkMessage({ type: "error", text: result.message });
          return;
        }
        setBulkMessage({ type: "success", text: result.message });
        setSelectedVideoIds([]);
        clearAdminVideosCache();
        await loadVideos({ force: true });
      } finally {
        setDeleteLoading(false);
      }
    })();
  }

  function getFullySelectedPlaylistsFromGroups(groups: CourseGroup[]): { courseId: string; courseTitle: string }[] {
    return groups
      .filter((g) => g.courseId !== null && g.videos.length > 0)
      .filter((g) => g.videos.every((v) => selectedVideoIds.includes(v.id)))
      .map((g) => ({ courseId: g.courseId as string, courseTitle: g.courseTitle }));
  }

  async function executeHidePlaylist(courseId: string): Promise<{ ok: boolean; message: string; videoIds: string[] }> {
    if (!supabase) return { ok: false, message: "연결되지 않았습니다.", videoIds: [] };
    const at = deletedAtNow();
    const result = await hidePlaylistWithVideos(supabase, courseId, at);
    if (!result.ok) return { ok: false, message: result.message, videoIds: [] };
    await revalidateAssignmentsForVideoIds(result.videoIds);
    return { ok: true, message: "재생목록을 숨겼습니다.", videoIds: result.videoIds };
  }

  function confirmHidePlaylist(courseId: string, courseTitle: string) {
    const msg =
      `「${courseTitle}」 재생목록을 목록에서 숨길까요?\n` +
      `포함된 영상도 함께 숨겨지며, 시청 기록은 유지됩니다.`;
    if (!confirm(msg)) return;
    void (async () => {
      setDeleteLoading(true);
      setBulkMessage(null);
      try {
        const result = await executeHidePlaylist(courseId);
        if (!result.ok) {
          setBulkMessage({ type: "error", text: result.message });
          return;
        }
        setSelectedVideoIds((prev) => prev.filter((id) => !result.videoIds.includes(id)));
        setBulkMessage({ type: "success", text: `「${courseTitle}」 재생목록을 숨겼습니다. 시청 기록은 유지됩니다.` });
        clearAdminVideosCache();
        await loadVideos({ force: true });
      } finally {
        setDeleteLoading(false);
      }
    })();
  }

  function confirmBulkHidePlaylists(targets: { courseId: string; courseTitle: string }[]) {
    if (targets.length === 0) return;
    const titles = targets.map((t) => `· ${t.courseTitle}`).join("\n");
    const msg =
      `다음 ${targets.length}개 재생목록을 목록에서 숨길까요?\n\n${titles}\n\n시청 기록은 유지됩니다.`;
    if (!confirm(msg)) return;
    void (async () => {
      setDeleteLoading(true);
      setBulkMessage(null);
      try {
        const failed: string[] = [];
        const hiddenVideoIds: string[] = [];
        for (const t of targets) {
          const result = await executeHidePlaylist(t.courseId);
          if (!result.ok) failed.push(t.courseTitle);
          else hiddenVideoIds.push(...result.videoIds);
        }
        if (failed.length > 0) {
          setBulkMessage({
            type: "error",
            text: `일부 재생목록 숨김에 실패했습니다: ${failed.join(", ")}`,
          });
        } else {
          setBulkMessage({
            type: "success",
            text: `${targets.length}개 재생목록을 숨겼습니다. 시청 기록은 유지됩니다.`,
          });
          setSelectedVideoIds((prev) => prev.filter((id) => !hiddenVideoIds.includes(id)));
        }
        clearAdminVideosCache();
        await loadVideos({ force: true });
      } finally {
        setDeleteLoading(false);
      }
    })();
  }

  function toggleSelectVideo(id: string) {
    setSelectedVideoIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectCourse(courseId: string | null) {
    const group = courseGroups.find((g) => g.courseId === courseId);
    if (!group) return;
    const ids = group.videos.map((v) => v.id);
    const allSelected = ids.every((id) => selectedVideoIds.includes(id));
    if (allSelected) {
      setSelectedVideoIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedVideoIds((prev) => [...new Set([...prev, ...ids])]);
    }
  }

  function toggleSelectAll() {
    if (displayedVideos.length === 0) return;
    const allSelected = displayedVideos.every((v) =>
      selectedVideoIds.includes(v.id)
    );
    if (allSelected) {
      const idsToUnselect = new Set(displayedVideos.map((v) => v.id));
      setSelectedVideoIds((prev) => prev.filter((id) => !idsToUnselect.has(id)));
    } else {
      setSelectedVideoIds((prev) => [
        ...new Set([...prev, ...displayedVideos.map((v) => v.id)]),
      ]);
    }
  }

  /** 재생목록(강좌) 순서: 위로 — 낙관적 업데이트 후 Supabase(courses) 동기화 */
  async function moveCourseUp(groupIndex: number) {
    if (!supabase || groupIndex <= 0) return;
    const groups = filteredPlaylistGroups;
    const prev = groups[groupIndex - 1];
    const curr = groups[groupIndex];
    if (!prev?.courseId || !curr?.courseId) return;
    const prevOrder = prev.courseSortOrder;
    const currOrder = curr.courseSortOrder;

    setReorderLoading(`course-${curr.courseId}`);
    clearAdminVideosCache();

    const previousGroups = courseGroups;
    setCourseGroups((prevGroups) => {
      const prevIdx = prevGroups.findIndex((g) => g.courseId === prev.courseId);
      const currIdx = prevGroups.findIndex((g) => g.courseId === curr.courseId);
      if (prevIdx === -1 || currIdx === -1) return prevGroups;
      const next = [...prevGroups];
      [next[prevIdx], next[currIdx]] = [next[currIdx], next[prevIdx]];
      return next;
    });

    try {
      const [prevRes, currRes] = await Promise.all([
        supabase.from("courses").update({ sort_order: currOrder }).eq("id", prev.courseId),
        supabase.from("courses").update({ sort_order: prevOrder }).eq("id", curr.courseId),
      ]);
      if (prevRes.error || currRes.error) {
        setCourseGroups(previousGroups);
        await loadVideos({ force: true });
        alert("재생목록 순서 변경에 실패했습니다.");
      }
    } finally {
      setReorderLoading(null);
    }
  }

  /** 재생목록(강좌) 순서: 아래로 — 낙관적 업데이트 후 Supabase(courses) 동기화 */
  async function moveCourseDown(groupIndex: number) {
    if (!supabase || groupIndex >= filteredPlaylistGroups.length - 1) return;
    const groups = filteredPlaylistGroups;
    const curr = groups[groupIndex];
    const next = groups[groupIndex + 1];
    if (!curr?.courseId || !next?.courseId) return;
    const currOrder = curr.courseSortOrder;
    const nextOrder = next.courseSortOrder;

    setReorderLoading(`course-${curr.courseId}`);
    clearAdminVideosCache();

    const previousGroups = courseGroups;
    setCourseGroups((prevGroups) => {
      const currIdx = prevGroups.findIndex((g) => g.courseId === curr.courseId);
      const nextIdx = prevGroups.findIndex((g) => g.courseId === next.courseId);
      if (currIdx === -1 || nextIdx === -1) return prevGroups;
      const nextArr = [...prevGroups];
      [nextArr[currIdx], nextArr[nextIdx]] = [nextArr[nextIdx], nextArr[currIdx]];
      return nextArr;
    });

    try {
      const [currRes, nextRes] = await Promise.all([
        supabase.from("courses").update({ sort_order: nextOrder }).eq("id", curr.courseId),
        supabase.from("courses").update({ sort_order: currOrder }).eq("id", next.courseId),
      ]);
      if (currRes.error || nextRes.error) {
        setCourseGroups(previousGroups);
        await loadVideos({ force: true });
        alert("재생목록 순서 변경에 실패했습니다.");
      }
    } finally {
      setReorderLoading(null);
    }
  }

  /** 영상 순서: 위로 (같은 강좌 내 또는 기타 영상 목록 내) — 낙관적 업데이트 후 Supabase 동기화 */
  async function moveVideoUp(courseId: string | null, videoIndex: number) {
    if (!supabase || videoIndex <= 0) return;
    const group = courseGroups.find((g) => g.courseId === courseId);
    if (!group) return;
    const prev = group.videos[videoIndex - 1];
    const curr = group.videos[videoIndex];
    if (!prev || !curr) return;
    setReorderLoading(`video-${curr.id}`);
    clearAdminVideosCache();

    const previousGroups = courseGroups;
    setCourseGroups((prevGroups) => {
      const gIdx = prevGroups.findIndex((g) => g.courseId === courseId);
      if (gIdx === -1) return prevGroups;
      const nextVideos = [...prevGroups[gIdx].videos];
      [nextVideos[videoIndex - 1], nextVideos[videoIndex]] = [nextVideos[videoIndex], nextVideos[videoIndex - 1]];
      const next = [...prevGroups];
      next[gIdx] = { ...next[gIdx], videos: nextVideos };
      return next;
    });

    try {
      const [prevOrder, currOrder] = [prev.sort_order ?? 0, curr.sort_order ?? 0];
      const [prevRes, currRes] = await Promise.all([
        supabase.from("videos").update({ sort_order: currOrder }).eq("id", prev.id),
        supabase.from("videos").update({ sort_order: prevOrder }).eq("id", curr.id),
      ]);
      if (prevRes.error || currRes.error) {
        setCourseGroups(previousGroups);
        await loadVideos({ force: true });
        alert("영상 순서 변경에 실패했습니다.");
      }
    } finally {
      setReorderLoading(null);
    }
  }

  /** 영상 순서: 아래로 — 낙관적 업데이트 후 Supabase 동기화 */
  async function moveVideoDown(courseId: string | null, videoIndex: number) {
    if (!supabase || videoIndex >= (courseGroups.find((g) => g.courseId === courseId)?.videos.length ?? 0) - 1) return;
    const group = courseGroups.find((g) => g.courseId === courseId);
    if (!group) return;
    const curr = group.videos[videoIndex];
    const next = group.videos[videoIndex + 1];
    if (!curr || !next) return;
    setReorderLoading(`video-${curr.id}`);
    clearAdminVideosCache();

    const previousGroups = courseGroups;
    setCourseGroups((prevGroups) => {
      const gIdx = prevGroups.findIndex((g) => g.courseId === courseId);
      if (gIdx === -1) return prevGroups;
      const nextVideos = [...prevGroups[gIdx].videos];
      [nextVideos[videoIndex], nextVideos[videoIndex + 1]] = [nextVideos[videoIndex + 1], nextVideos[videoIndex]];
      const next = [...prevGroups];
      next[gIdx] = { ...next[gIdx], videos: nextVideos };
      return next;
    });

    try {
      const [currOrder, nextOrder] = [curr.sort_order ?? 0, next.sort_order ?? 0];
      const [currRes, nextRes] = await Promise.all([
        supabase.from("videos").update({ sort_order: nextOrder }).eq("id", curr.id),
        supabase.from("videos").update({ sort_order: currOrder }).eq("id", next.id),
      ]);
      if (currRes.error || nextRes.error) {
        setCourseGroups(previousGroups);
        await loadVideos({ force: true });
        alert("영상 순서 변경에 실패했습니다.");
      }
    } finally {
      setReorderLoading(null);
    }
  }

  async function handleAssignSubmit() {
    if (!supabase || selectedVideoIds.length === 0) return;
    let userIds: string[] = [];
    if (assignTarget === "class") {
      if (!assignClassId) {
        setAssignMessage({ type: "error", text: "반을 선택해 주세요." });
        return;
      }
      userIds = students.filter((s) => s.class_id === assignClassId).map((s) => s.id);
    } else {
      userIds = assignStudentIds;
    }
    if (userIds.length === 0) {
      setAssignMessage({ type: "error", text: "대상 학생이 없습니다." });
      return;
    }
    setAssignLoading(true);
    setAssignMessage(null);
    try {
      let added = 0;
      const newIds: string[] = [];
      for (const videoId of selectedVideoIds) {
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

        for (const userId of userIds) {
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
              is_priority: assignPriority,
              prevent_skip: preventSkip,
            })
            .select("id")
            .single();
          if (!error) {
            added += 1;
            if (row?.id) newIds.push(row.id);
          }
        }
      }
      setAssignMessage({ type: "success", text: `선택한 ${selectedVideoIds.length}개 영상을 ${userIds.length}명에게 할당했습니다. (중복 제외 ${added}건 추가)` });
      setSelectedVideoIds([]);
      setAssignModalOpen(false);
      if (accessToken && newIds.length > 0) {
        revalidateStudentPathsInBackground(accessToken, newIds);
      }
      setAssignClassId("");
      setAssignStudentIds([]);
      setAssignStudentSearch("");
      setAssignPriority(false);
      await loadVideos({ force: true });
    } catch (err: unknown) {
      setAssignMessage({ type: "error", text: err instanceof Error ? err.message : "할당 실패" });
    } finally {
      setAssignLoading(false);
    }
  }

  async function handleSettingsSubmit() {
    if (!supabase || selectedVideoIds.length === 0) return;
    if (settingsVisible === null && settingsWeekly === null && settingsPreventSkip === null) {
      setSettingsMessage({ type: "error", text: "노출, 주간 과제, 스킵 방지 중 하나 이상을 선택해 주세요." });
      return;
    }
    let userIds: string[] = [];
    if (settingsTarget === "all") {
      const { data } = await supabase.from("assignments").select("user_id").in("video_id", selectedVideoIds);
      const rows = (data ?? []) as { user_id: string }[];
      userIds = [...new Set(rows.map((a) => a.user_id))];
    } else if (settingsTarget === "class") {
      if (!settingsClassId) {
        setSettingsMessage({ type: "error", text: "반을 선택해 주세요." });
        return;
      }
      userIds = students.filter((s) => s.class_id === settingsClassId).map((s) => s.id);
    } else {
      userIds = settingsStudentIds;
    }
    if (userIds.length === 0) {
      setSettingsMessage({ type: "error", text: "대상이 없습니다." });
      return;
    }
    setSettingsLoading(true);
    setSettingsMessage(null);
    try {
      const updates: { is_visible?: boolean; is_weekly_assignment?: boolean; prevent_skip?: boolean } = {};
      if (settingsVisible !== null) updates.is_visible = settingsVisible;
      if (settingsWeekly !== null) updates.is_weekly_assignment = settingsWeekly;
      if (settingsPreventSkip !== null) updates.prevent_skip = settingsPreventSkip;
      const { error } = await supabase
        .from("assignments")
        .update(updates)
        .in("video_id", selectedVideoIds)
        .in("user_id", userIds);
      if (error) throw error;
      setSettingsMessage({ type: "success", text: "설정이 적용되었습니다." });
      setSettingsModalOpen(false);
      setSettingsVisible(null);
      setSettingsWeekly(null);
      setSettingsPreventSkip(null);
      setSettingsClassId("");
      setSettingsStudentIds([]);
      setSelectedVideoIds([]);
      await loadVideos({ force: true });
    } catch (err: unknown) {
      setSettingsMessage({ type: "error", text: err instanceof Error ? err.message : "설정 적용 실패" });
    } finally {
      setSettingsLoading(false);
    }
  }

  async function handleToggleVideoPreventSkip(videoId: string, current: boolean | null | undefined) {
    if (!supabase) return;
    const next = !(current ?? true);
    setPreventSkipToggleVideoId(videoId);
    try {
      const { error } = await supabase
        .from("videos")
        .update({ prevent_skip_default: next })
        .eq("id", videoId);
      if (error) throw error;
      const { error: assignError } = await supabase
        .from("assignments")
        .update({ prevent_skip: next })
        .eq("video_id", videoId);
      if (assignError) throw assignError;
      clearAdminVideosCache();
      await loadVideos({ force: true });
    } catch (err) {
      console.error(err);
      setBulkMessage({ type: "error", text: "스킵 방지 기본값 변경에 실패했습니다." });
    } finally {
      setPreventSkipToggleVideoId(null);
    }
  }

  function getCoursePreventSkipState(videos: VideoWithCourse[]): "on" | "off" | "mixed" {
    if (videos.length === 0) return "off";
    const allOn = videos.every((v) => (v.prevent_skip_default ?? true) === true);
    const allOff = videos.every((v) => v.prevent_skip_default === false);
    if (allOn) return "on";
    if (allOff) return "off";
    return "mixed";
  }

  async function handleToggleCoursePreventSkip(courseKey: string | null, videos: VideoWithCourse[]) {
    if (!supabase || videos.length === 0) return;
    const state = getCoursePreventSkipState(videos);
    const next = state !== "on"; // 한 번이라도 OFF나 mixed이면 전체 ON, 전부 ON이면 전체 OFF
    const key = courseKey ?? "__none__";
    setPreventSkipToggleCourseKey(key);
    try {
      const videoIds = videos.map((v) => v.id);
      let query = supabase.from("videos").update({ prevent_skip_default: next });
      if (courseKey == null) {
        query = query.is("course_id", null);
      } else {
        query = query.eq("course_id", courseKey);
      }
      const { error } = await query;
      if (error) throw error;
      const { error: assignError } = await supabase
        .from("assignments")
        .update({ prevent_skip: next })
        .in("video_id", videoIds);
      if (assignError) throw assignError;
      clearAdminVideosCache();
      await loadVideos({ force: true });
    } catch (err) {
      console.error(err);
      setBulkMessage({ type: "error", text: "재생목록 스킵 방지 기본값 변경에 실패했습니다." });
    } finally {
      setPreventSkipToggleCourseKey(null);
    }
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold text-slate-900 dark:text-white">영상 관리</h1>
      <p className="mb-8 text-slate-600 dark:text-slate-400">
        YouTube URL 또는 재생목록으로 등록 후, 영상·재생목록 단위로 학생/반에 할당하고, 노출·주간과제를 학생/반별로 지정할 수 있습니다.
      </p>

      {/* 재생목록 한 번에 등록 */}
      <section className="mb-10 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 shadow-sm dark:border-emerald-800 dark:bg-emerald-900/20">
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">YouTube 재생목록으로 한 번에 등록</h2>
        <form onSubmit={handleImportPlaylist} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">재생목록 URL</label>
            <input
              type="url"
              value={playlistUrl}
              onChange={(e) => setPlaylistUrl(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=PL..."
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">강좌 이름 (선택)</label>
            <input
              type="text"
              value={playlistCourseTitle}
              onChange={(e) => setPlaylistCourseTitle(e.target.value)}
              placeholder="비우면 재생목록 제목 사용"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
            />
          </div>
          {playlistMessage && (
            <div className={`rounded-lg px-4 py-3 text-sm ${playlistMessage.type === "error" ? "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400" : "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400"}`}>
              {playlistMessage.text}
            </div>
          )}
          <button type="submit" disabled={playlistLoading} className="rounded-lg bg-emerald-600 px-4 py-2.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
            {playlistLoading ? "가져오는 중..." : "재생목록 가져와서 강좌로 등록"}
          </button>
        </form>
      </section>

      {/* 단일 영상 등록 */}
      <form onSubmit={handleAdd} className="mb-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">YouTube URL (단일 영상)</label>
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
        />
        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">제목 (선택)</label>
        <input
          type="text"
          value={titleInput}
          onChange={(e) => setTitleInput(e.target.value)}
          placeholder="비우면 자동"
          className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
        />
        {message && (
          <div className={`mb-4 rounded-lg px-4 py-3 text-sm ${message.type === "error" ? "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400" : "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400"}`}>
            {message.text}
          </div>
        )}
        <button type="submit" disabled={submitLoading} className="rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
          {submitLoading ? "등록 중..." : "영상 등록"}
        </button>
      </form>

      {/* 등록된 재생목록 / 등록된 영상: 탭 + 할당/설정 */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("playlist")}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                activeTab === "playlist"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600"
              }`}
            >
              등록된 재생목록
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("single")}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                activeTab === "single"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600"
              }`}
            >
              등록된 영상
            </button>
            <button
              type="button"
              onClick={handleRefreshAllTitles}
              disabled={refreshTitlesLoading}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-slate-200 dark:hover:bg-zinc-700"
            >
              {refreshTitlesLoading ? "업데이트 중…" : "등록된 영상 제목 일괄 업데이트"}
            </button>
          </div>
        </div>
        {refreshTitlesMessage && (
          <div
            className={`mb-4 rounded-lg px-4 py-3 text-sm ${
              refreshTitlesMessage.type === "error"
                ? "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                : "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400"
            }`}
          >
            {refreshTitlesMessage.text}
          </div>
        )}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {(playlistGroups.length > 0 || standaloneVideos.length > 0) && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
              <input
                type="text"
                value={videoSearchTitle}
                onChange={(e) => setVideoSearchTitle(e.target.value)}
                placeholder="제목으로 검색..."
                className="min-w-[140px] basis-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white sm:max-w-xs sm:basis-auto"
              />
              {activeTab === "playlist" && (
                <>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">재생목록</span>
                    <ListSortDropdown value={playlistListSort} onChange={setPlaylistListSort} />
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">재생목록 내 영상</span>
                    <ListSortDropdown value={playlistVideoListSort} onChange={setPlaylistVideoListSort} />
                  </div>
                </>
              )}
              {activeTab === "single" && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">등록된 영상</span>
                  <ListSortDropdown value={singleVideoListSort} onChange={setSingleVideoListSort} />
                </div>
              )}
            </div>
          )}
          {displayedVideos.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={
                    displayedVideos.length > 0 &&
                    displayedVideos.every((v) => selectedVideoIds.includes(v.id))
                  }
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                전체 선택
              </label>
              {selectedVideoIds.length > 0 && (
                <>
                  <button type="button" onClick={() => { setAssignMessage(null); setAssignModalOpen(true); }} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
                    선택 항목 학생/반에 할당
                  </button>
                  <button type="button" onClick={() => { setSettingsMessage(null); setSettingsModalOpen(true); }} className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-300 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600">
                    선택 항목 노출/주간과제 설정 (학생·반별)
                  </button>
                  {activeTab === "playlist" && fullySelectedPlaylists.length > 0 && (
                    <button
                      type="button"
                      onClick={() => confirmBulkHidePlaylists(fullySelectedPlaylists)}
                      disabled={deleteLoading}
                      className="rounded-lg bg-red-100 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-200 disabled:opacity-50 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                    >
                      {deleteLoading ? "삭제 중..." : `선택 재생목록 삭제 (${fullySelectedPlaylists.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={confirmBulkHideVideos}
                    disabled={deleteLoading}
                    className="rounded-lg bg-red-100 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-200 disabled:opacity-50 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                  >
                    {deleteLoading ? "삭제 중..." : "선택 항목 삭제"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {bulkMessage && <p className={`mb-4 text-sm ${bulkMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>{bulkMessage.text}</p>}
        {loading ? (
          <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" /></div>
        ) : displayedVideos.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-slate-400">
            {videoSearchTitle.trim() &&
            (activeTab === "playlist" ? playlistGroups : standaloneVideos).length > 0
              ? "제목에 맞는 영상이 없습니다."
              : activeTab === "playlist"
                ? "등록된 재생목록이 없습니다."
                : "등록된 영상이 없습니다."}
          </div>
        ) : activeTab === "playlist" ? (
          <div className="space-y-4">
            {displayPlaylistGroups.map((group) => {
              const groupIndex = filteredPlaylistGroups.findIndex((g) => g.courseId === group.courseId);
              const sourceGroup = filteredPlaylistGroups[groupIndex] ?? group;
              const ids = group.videos.map((v) => v.id);
              const allInGroupSelected =
                ids.length > 0 && ids.every((id) => selectedVideoIds.includes(id));
              const isExpanded = expandedCourseId === group.courseId;
              const courseBusy = group.courseId && reorderLoading === `course-${group.courseId}`;
              const courseKey = group.courseId ?? "__none__";
              const preventState = getCoursePreventSkipState(group.videos);
              return (
                <div
                  key={group.courseId ?? "none"}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 max-md:items-start max-md:flex-wrap dark:border-zinc-700">
                    <div className="flex min-w-0 flex-1 items-center gap-3 max-md:min-w-full max-md:basis-full">
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveCourseUp(groupIndex)}
                          disabled={groupIndex <= 0 || !!courseBusy}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-700 dark:hover:text-slate-300"
                          title="위로"
                          aria-label="재생목록 위로"
                        >
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCourseDown(groupIndex)}
                          disabled={groupIndex === filteredPlaylistGroups.length - 1 || !!courseBusy}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-700 dark:hover:text-slate-300"
                          title="아래로"
                          aria-label="재생목록 아래로"
                        >
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                        </button>
                      </div>
                      <input
                        type="checkbox"
                        checked={allInGroupSelected}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleSelectCourse(group.courseId);
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        onClick={(e) => e.stopPropagation()}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCourseId(
                            isExpanded ? null : (group.courseId as string | null)
                          )
                        }
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left max-md:items-start max-md:flex-wrap"
                      >
                        <div className="min-w-0 max-md:w-full max-md:basis-full">
                          <h3 className="break-words text-base font-semibold text-slate-800 [overflow-wrap:anywhere] dark:text-white md:truncate">
                            {group.courseTitle}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            재생목록 내 영상 {group.videos.length}개
                          </p>
                        </div>
                        <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
                          {isExpanded ? "접기 ▲" : "영상 보기 ▼"}
                        </span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {group.courseId && (
                        <button
                          type="button"
                          onClick={() => confirmHidePlaylist(group.courseId as string, group.courseTitle)}
                          disabled={deleteLoading}
                          className="rounded-lg bg-red-100 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-200 disabled:opacity-50 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                        >
                          재생목록 삭제
                        </button>
                      )}
                      {group.courseId && (
                        <button
                          type="button"
                          onClick={() => openAddVideoToCourseModal(group.courseId as string, group.courseTitle, group.videos)}
                          className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50"
                        >
                          영상 추가
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openCourseAssigneesModal(group.courseTitle, ids)}
                        className="rounded-lg bg-indigo-100 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:hover:bg-indigo-900/50"
                      >
                        배정 학생
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCoursePreventSkip(group.courseId, group.videos)}
                        disabled={preventSkipToggleCourseKey === courseKey || !!courseBusy}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                          preventState === "on"
                            ? "bg-sky-100 text-sky-700 hover:bg-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:hover:bg-sky-900/50"
                            : preventState === "off"
                              ? "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-slate-300 dark:hover:bg-zinc-700"
                              : "bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50"
                        }`}
                      >
                        {preventSkipToggleCourseKey === courseKey
                          ? "변경 중..."
                          : preventState === "on"
                            ? "스킵 방지 전체 ON"
                            : preventState === "off"
                              ? "스킵 방지 전체 OFF"
                              : "스킵 방지 혼합"}
                      </button>
                    </div>
                  </div>
                  {isExpanded && (
                    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {group.videos.map((v) => {
                        const videoIndex = sourceGroup.videos.findIndex((vv) => vv.id === v.id);
                        const videoBusy = reorderLoading === `video-${v.id}`;
                        return (
                          <li
                            key={v.id}
                            className="flex items-center gap-3 bg-slate-50/60 px-4 py-3 max-md:items-start max-md:flex-wrap dark:bg-zinc-900"
                          >
                            <div className="flex flex-col gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => moveVideoUp(group.courseId, videoIndex)}
                                disabled={videoIndex <= 0 || !!videoBusy}
                                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-600 dark:hover:text-slate-300"
                                title="위로"
                                aria-label="영상 위로"
                              >
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => moveVideoDown(group.courseId, videoIndex)}
                                disabled={videoIndex >= sourceGroup.videos.length - 1 || videoIndex < 0 || !!videoBusy}
                                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-600 dark:hover:text-slate-300"
                                title="아래로"
                                aria-label="영상 아래로"
                              >
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                              </button>
                            </div>
                            <input
                              type="checkbox"
                              checked={selectedVideoIds.includes(v.id)}
                              onChange={() => toggleSelectVideo(v.id)}
                              className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-zinc-700">
                              <img
                                src={getThumbnailUrl(v.video_id)}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1 max-md:w-full max-md:min-w-full max-md:basis-full">
                              <p className="break-words text-sm font-medium text-slate-900 [overflow-wrap:anywhere] dark:text-white md:line-clamp-2">
                                <a
                                  href={`https://www.youtube.com/watch?v=${v.video_id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  {v.title}
                                </a>
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {v.video_id}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVideoIds([v.id]);
                                setAssignMessage(null);
                                setAssignModalOpen(true);
                              }}
                              className="shrink-0 rounded-lg bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50"
                            >
                              배정
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleVideoPreventSkip(v.id, v.prevent_skip_default)}
                              disabled={preventSkipToggleVideoId === v.id}
                              className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium ${
                                (v.prevent_skip_default ?? true)
                                  ? "bg-sky-100 text-sky-700 hover:bg-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:hover:bg-sky-900/50"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-slate-300 dark:hover:bg-zinc-700"
                              }`}
                            >
                              {preventSkipToggleVideoId === v.id
                                ? "변경 중..."
                                : (v.prevent_skip_default ?? true)
                                  ? "스킵 방지 ON"
                                  : "스킵 방지 OFF"}
                            </button>
                            <button
                              type="button"
                              onClick={() => openVideoDetailModal(v.id, v.title)}
                              className="shrink-0 rounded-lg bg-indigo-100 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:hover:bg-indigo-900/50"
                            >
                              배정 현황
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmHideVideo(v.id)}
                              className="shrink-0 rounded-lg bg-red-100 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                            >
                              삭제
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <ul className="space-y-3">
            {(() => {
              const standaloneGroup = courseGroups.find((g) => g.courseId === null);
              const standaloneVideosList = standaloneGroup?.videos ?? [];
              return displayStandaloneVideos.map((v) => {
                const videoIndex = standaloneVideosList.findIndex((vv) => vv.id === v.id);
                const videoBusy = reorderLoading === `video-${v.id}`;
                return (
                  <li
                    key={v.id}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm max-md:items-start max-md:flex-wrap dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveVideoUp(null, videoIndex)}
                        disabled={videoIndex <= 0 || !!videoBusy}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-600 dark:hover:text-slate-300"
                        title="위로"
                        aria-label="영상 위로"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => moveVideoDown(null, videoIndex)}
                        disabled={videoIndex >= standaloneVideosList.length - 1 || videoIndex < 0 || !!videoBusy}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-zinc-600 dark:hover:text-slate-300"
                        title="아래로"
                        aria-label="영상 아래로"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                      </button>
                    </div>
                    <input
                      type="checkbox"
                      checked={selectedVideoIds.includes(v.id)}
                      onChange={() => toggleSelectVideo(v.id)}
                      className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-zinc-700">
                      <img
                        src={getThumbnailUrl(v.video_id)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 max-md:w-full max-md:min-w-full max-md:basis-full">
                      <p className="break-words text-sm font-medium text-slate-900 [overflow-wrap:anywhere] dark:text-white md:line-clamp-2">
                        <a
                          href={`https://www.youtube.com/watch?v=${v.video_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {v.title}
                        </a>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {v.video_id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVideoIds([v.id]);
                        setAssignMessage(null);
                        setAssignModalOpen(true);
                      }}
                      className="shrink-0 rounded-lg bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50"
                    >
                      배정
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleVideoPreventSkip(v.id, v.prevent_skip_default)}
                      disabled={preventSkipToggleVideoId === v.id}
                      className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium ${
                        (v.prevent_skip_default ?? true)
                          ? "bg-sky-100 text-sky-700 hover:bg-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:hover:bg-sky-900/50"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-slate-300 dark:hover:bg-zinc-700"
                      }`}
                    >
                      {preventSkipToggleVideoId === v.id
                        ? "변경 중..."
                        : (v.prevent_skip_default ?? true)
                          ? "스킵 방지 ON"
                          : "스킵 방지 OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openVideoDetailModal(v.id, v.title)}
                      className="shrink-0 rounded-lg bg-indigo-100 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:hover:bg-indigo-900/50"
                    >
                      배정 현황
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmHideVideo(v.id)}
                      className="shrink-0 rounded-lg bg-red-100 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                    >
                      삭제
                    </button>
                  </li>
                );
              });
            })()}
          </ul>
        )}
      </section>

      {/* 영상별 배정 현황 모달 (이름 / 진도율 / 최근 시청일) */}
      <Modal
        open={!!videoDetailModal}
        onClose={() => setVideoDetailModal(null)}
        labelledBy="video-detail-modal-title"
      >
        {videoDetailModal && (
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="border-b border-slate-200 px-4 py-3 dark:border-zinc-700">
              <h2 id="video-detail-modal-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                배정 현황
              </h2>
              <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400" title={videoDetailModal.title}>
                {videoDetailModal.title}
              </p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
              {detailLoading ? (
                <div className="flex justify-center py-8">
                  <LoadingSpinner />
                </div>
              ) : assignmentDetailList.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  이 영상을 배정받은 학생이 없습니다.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-700">
                      <th className="py-2 pr-4 font-medium text-slate-600 dark:text-slate-400">이름</th>
                      <th className="py-2 pr-4 font-medium text-slate-600 dark:text-slate-400">진도율</th>
                      <th className="py-2 pr-4 font-medium text-slate-600 dark:text-slate-400">완료</th>
                      <th className="py-2 font-medium text-slate-600 dark:text-slate-400">최근 시청일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignmentDetailList.map((row) => (
                      <tr key={row.user_id} className="border-b border-slate-100 last:border-0 dark:border-zinc-700/50">
                        <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">
                          {row.full_name || row.email || row.user_id.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className={progressPercentClass(row)}>
                            {row.progress_percent.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-2.5 pr-4">
                          <AssignmentCompletionBadge row={row} staff />
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-400">
                          {row.last_watched_at
                            ? new Date(row.last_watched_at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short", hour12: false })
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="border-t border-slate-200 px-4 py-3 dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setVideoDetailModal(null)}
                className="w-full rounded-lg bg-slate-200 py-2 text-sm font-medium text-slate-800 hover:bg-slate-300 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600"
              >
                닫기
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 재생목록별 배정 학생 모달 (이름만) */}
      <Modal
        open={!!courseAssigneesModal}
        onClose={() => setCourseAssigneesModal(null)}
        labelledBy="course-assignees-modal-title"
      >
        {courseAssigneesModal && (
          <div
            className="max-h-[85vh] w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="border-b border-slate-200 px-4 py-3 dark:border-zinc-700">
              <h2 id="course-assignees-modal-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                배정 학생
              </h2>
              <p className="mt-0.5 break-words text-sm text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                {courseAssigneesModal.title}
              </p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
              {courseAssigneesLoading ? (
                <div className="flex justify-center py-8">
                  <LoadingSpinner />
                </div>
              ) : courseAssigneeList.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  배정된 학생 없음
                </p>
              ) : (
                <ul className="space-y-1" role="list">
                  {courseAssigneeList.map((row) => (
                    <li
                      key={row.user_id}
                      className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm font-medium text-slate-800 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-slate-200"
                    >
                      {row.full_name || row.email || row.user_id.slice(0, 8)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-slate-200 px-4 py-3 dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setCourseAssigneesModal(null)}
                className="w-full rounded-lg bg-slate-200 py-2 text-sm font-medium text-slate-800 hover:bg-slate-300 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600"
              >
                닫기
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 재생목록에 영상 추가 모달 */}
      <Modal
        open={!!addVideoToCourseModal}
        onClose={() => setAddVideoToCourseModal(null)}
        dismissDisabled={addVideoToCourseLoading}
        labelledBy="add-video-to-course-modal-title"
      >
        {addVideoToCourseModal && (
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900"
          >
            <h2 id="add-video-to-course-modal-title" className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">
              영상 추가
            </h2>
            <p className="mb-4 break-words text-sm text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
              재생목록: {addVideoToCourseModal.courseTitle}
            </p>
            <form onSubmit={handleAddVideoToCourse}>
              <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">YouTube URL</label>
              <input
                type="url"
                value={addVideoToCourseUrl}
                onChange={(e) => setAddVideoToCourseUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                required
                disabled={addVideoToCourseLoading}
                className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
              />
              <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">제목 (선택)</label>
              <input
                type="text"
                value={addVideoToCourseTitle}
                onChange={(e) => setAddVideoToCourseTitle(e.target.value)}
                placeholder="비우면 자동"
                disabled={addVideoToCourseLoading}
                className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-slate-900 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
              />
              {addVideoToCourseMessage && (
                <div
                  className={`mb-4 rounded-lg px-4 py-3 text-sm ${
                    addVideoToCourseMessage.type === "error"
                      ? "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                      : "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400"
                  }`}
                >
                  {addVideoToCourseMessage.text}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAddVideoToCourseModal(null)}
                  disabled={addVideoToCourseLoading}
                  className="flex-1 rounded-lg bg-slate-200 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-300 disabled:opacity-50 dark:bg-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-600"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={addVideoToCourseLoading}
                  className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {addVideoToCourseLoading ? "추가 중..." : "추가"}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* 할당 모달 */}
      <Modal open={assignModalOpen} onClose={() => setAssignModalOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">선택한 영상을 할당</h3>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">대상: {selectedVideoIds.length}개 영상</p>
            <div className="mb-4 flex gap-4">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="assignTarget" checked={assignTarget === "class"} onChange={() => setAssignTarget("class")} className="text-indigo-600" />
                반으로 할당
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="assignTarget" checked={assignTarget === "student"} onChange={() => setAssignTarget("student")} className="text-indigo-600" />
                학생 선택
              </label>
            </div>
            <div className="mb-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={assignPriority}
                  onChange={(e) => setAssignPriority(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  이 영상을 <span className="font-semibold text-indigo-600 dark:text-indigo-400">우선 학습</span>으로 표시
                  <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">(학생 화면 상단에 [우선 학습] 배지로 노출)</span>
                </span>
              </label>
            </div>
            {assignTarget === "class" && (
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">반 선택</label>
                <select value={assignClassId} onChange={(e) => setAssignClassId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white">
                  <option value="">선택</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
            )}
            {assignTarget === "student" && (
              <div className="mb-4">
                <input
                  type="text"
                  value={assignStudentSearch}
                  onChange={(e) => setAssignStudentSearch(e.target.value)}
                  placeholder="학생 이름으로 검색..."
                  className="mb-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white dark:placeholder:text-zinc-500"
                />
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
                  {(() => {
                    const q = assignStudentSearch.trim().toLowerCase();
                    const list = q ? students.filter((s) => (s.full_name ?? "").toLowerCase().includes(q)) : students;
                    return list.length === 0 ? (
                      <p className="py-2 text-center text-sm text-slate-500 dark:text-zinc-400">{q ? "검색 결과가 없습니다." : "학생이 없습니다."}</p>
                    ) : (
                      list.map((s) => (
                        <label key={s.id} className="flex cursor-pointer items-center gap-2 py-1">
                          <input type="checkbox" checked={assignStudentIds.includes(s.id)} onChange={() => setAssignStudentIds((prev) => prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id])} className="rounded text-indigo-600" />
                          <span className="text-sm">{s.full_name ?? s.email ?? s.id}</span>
                        </label>
                      ))
                    );
                  })()}
                </div>
                {assignStudentIds.length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">선택한 학생: {assignStudentIds.length}명</p>}
              </div>
            )}
            {assignMessage && <p className={`mb-4 text-sm ${assignMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>{assignMessage.text}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setAssignModalOpen(false)} className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:bg-zinc-700 dark:text-slate-200">취소</button>
              <button type="button" onClick={handleAssignSubmit} disabled={assignLoading} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">할당</button>
            </div>
          </div>
      </Modal>

      {/* 설정 모달 (노출/주간과제 학생·반별) */}
      <Modal open={settingsModalOpen} onClose={() => setSettingsModalOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">선택한 영상의 노출/주간과제 설정</h3>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">대상: {selectedVideoIds.length}개 영상</p>
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">적용 대상</label>
              <div className="flex flex-col gap-2">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="settingsTarget" checked={settingsTarget === "all"} onChange={() => setSettingsTarget("all")} className="text-indigo-600" />
                  해당 영상이 할당된 전체 학생
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="settingsTarget" checked={settingsTarget === "class"} onChange={() => setSettingsTarget("class")} className="text-indigo-600" />
                  특정 반
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="settingsTarget" checked={settingsTarget === "student"} onChange={() => setSettingsTarget("student")} className="text-indigo-600" />
                  특정 학생
                </label>
              </div>
            </div>
            {settingsTarget === "class" && (
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">반 선택</label>
                <select value={settingsClassId} onChange={(e) => setSettingsClassId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white">
                  <option value="">선택</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
            )}
            {settingsTarget === "student" && (
              <div className="mb-4">
                <input
                  type="text"
                  value={settingsStudentSearch}
                  onChange={(e) => setSettingsStudentSearch(e.target.value)}
                  placeholder="학생 이름으로 검색..."
                  className="mb-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white dark:placeholder:text-zinc-500"
                />
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
                  {(() => {
                    const q = settingsStudentSearch.trim().toLowerCase();
                    const list = q ? students.filter((s) => (s.full_name ?? "").toLowerCase().includes(q)) : students;
                    return list.length === 0 ? (
                      <p className="py-2 text-center text-sm text-slate-500 dark:text-zinc-400">{q ? "검색 결과가 없습니다." : "학생이 없습니다."}</p>
                    ) : (
                      list.map((s) => (
                        <label key={s.id} className="flex cursor-pointer items-center gap-2 py-1">
                          <input type="checkbox" checked={settingsStudentIds.includes(s.id)} onChange={() => setSettingsStudentIds((prev) => prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id])} className="rounded text-indigo-600" />
                          <span className="text-sm">{s.full_name ?? s.email ?? s.id}</span>
                        </label>
                      ))
                    );
                  })()}
                </div>
                {settingsStudentIds.length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">선택한 학생: {settingsStudentIds.length}명</p>}
              </div>
            )}
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">노출</label>
              <div className="flex gap-4">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="visible" checked={settingsVisible === true} onChange={() => setSettingsVisible(true)} className="text-indigo-600" />
                  노출
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="visible" checked={settingsVisible === false} onChange={() => setSettingsVisible(false)} className="text-indigo-600" />
                  비노출
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="visible" checked={settingsVisible === null} onChange={() => setSettingsVisible(null)} className="text-indigo-600" />
                  변경 안 함
                </label>
              </div>
            </div>
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">주간 과제</label>
              <div className="flex gap-4">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="weekly" checked={settingsWeekly === true} onChange={() => setSettingsWeekly(true)} className="text-indigo-600" />
                  지정
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="weekly" checked={settingsWeekly === false} onChange={() => setSettingsWeekly(false)} className="text-indigo-600" />
                  해제
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="weekly" checked={settingsWeekly === null} onChange={() => setSettingsWeekly(null)} className="text-indigo-600" />
                  변경 안 함
                </label>
              </div>
            </div>
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">스킵 방지</label>
              <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">설정한 영상(재생목록/단일 영상)의 배정에 대해, 스킵 방지 기능을 한 번에 켜거나 끌 수 있습니다.</p>
              <div className="flex gap-4">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="preventSkip" checked={settingsPreventSkip === true} onChange={() => setSettingsPreventSkip(true)} className="text-indigo-600" />
                  켜기 (건너뛰기 방지)
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="preventSkip" checked={settingsPreventSkip === false} onChange={() => setSettingsPreventSkip(false)} className="text-indigo-600" />
                  끄기 (건너뛰기 허용)
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="preventSkip" checked={settingsPreventSkip === null} onChange={() => setSettingsPreventSkip(null)} className="text-indigo-600" />
                  변경 안 함
                </label>
              </div>
            </div>
            {settingsMessage && <p className={`mb-4 text-sm ${settingsMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>{settingsMessage.text}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setSettingsModalOpen(false)} className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:bg-zinc-700 dark:text-slate-200">취소</button>
              <button type="button" onClick={handleSettingsSubmit} disabled={settingsLoading} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">적용</button>
            </div>
          </div>
      </Modal>
    </div>
  );
}
