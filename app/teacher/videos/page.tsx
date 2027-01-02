"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { extractYoutubePlaylistId, extractYoutubeVideoId } from "@/lib/youtube";
import LoadingSpinner from "@/components/LoadingSpinner";
import StaffPageHero from "@/components/staff/StaffPageHero";
import StaffVideoImportBar from "@/components/staff/videos/StaffVideoImportBar";
import StaffTeacherVideoLibrary from "@/components/staff/videos/StaffTeacherVideoLibrary";
import ListSortDropdown from "@/components/ListSortDropdown";
import Modal from "@/components/Modal";
import { earliestCreatedAt, sortArray, type ListSortOption } from "@/lib/listSort";
import { sortVideosInCourseDefaultOrder } from "@/lib/staff/staffVideoCourseGroups";

interface VideoRow {
  id: string;
  title: string;
  video_id: string;
  course_id: string | null;
  sort_order?: number | null;
  created_at?: string | null;
  duration_sec?: number | null;
  courses?: { id: string; title: string; playlist_id?: string | null; sort_order?: number | null } | null;
}

interface StudentRow {
  id: string;
  full_name: string | null;
  email: string | null;
}

interface CourseGroup {
  courseId: string | null;
  courseTitle: string;
  courseSortOrder: number;
  videos: VideoRow[];
}

import {
  getTeacherVideosCacheGeneration,
  isTeacherVideosCacheFresh,
  isTeacherVideosCacheGenerationCurrent,
  peekTeacherVideosCache,
  setTeacherVideosCacheIfCurrent,
} from "@/lib/pageWarmup/teacherVideos";
import { invalidateStaffListCachesAfterMutation } from "@/lib/pageWarmup/staffCacheInvalidate";
import { runStaffListRefreshInBackground } from "@/lib/staff/runStaffListRefreshInBackground";
import { staffListNeedsNetwork, type StaffListLoadOptions } from "@/lib/staff/staffListLoad";

export default function TeacherVideosPage() {
  const { accessToken } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [playlistMessage, setPlaylistMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignStudentIds, setAssignStudentIds] = useState<string[]>([]);
  const [assignStudentSearch, setAssignStudentSearch] = useState("");
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignMessage, setAssignMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [searchTitle, setSearchTitle] = useState("");
  const [activeTab, setActiveTab] = useState<"playlist" | "single" | "other">("playlist");
  const [importUrl, setImportUrl] = useState("");
  const [importHint, setImportHint] = useState<string | null>(null);
  const [importKindChoiceOpen, setImportKindChoiceOpen] = useState(false);
  const [importMetaOpen, setImportMetaOpen] = useState<"playlist" | "video" | null>(null);
  const [importMetaUrl, setImportMetaUrl] = useState("");
  const [importMetaTitle, setImportMetaTitle] = useState("");
  const [importMetaCourseTitle, setImportMetaCourseTitle] = useState("");
  /** 재생목록 탭에서 펼친 재생목록: courseId (접히면 null) */
  const [expandedPlaylistCourseKey, setExpandedPlaylistCourseKey] = useState<string | null>(null);
  const [playlistListSort, setPlaylistListSort] = useState<ListSortOption>("");
  const [singleVideoListSort, setSingleVideoListSort] = useState<ListSortOption>("");
  const [playlistVideoListSort, setPlaylistVideoListSort] = useState<ListSortOption>("");

  function refreshListsAfterMutation(): void {
    invalidateStaffListCachesAfterMutation();
    runStaffListRefreshInBackground(() => load({ force: true, background: true }));
  }

  async function load(opts?: StaffListLoadOptions) {
    if (!supabase) {
      setLoading(false);
      return;
    }

    const generationAtFetchStart = getTeacherVideosCacheGeneration();
    const peeked = peekTeacherVideosCache();
    const needNetwork = staffListNeedsNetwork(opts, peeked, isTeacherVideosCacheFresh);

    if (!opts?.background) {
      if (peeked) {
        setVideos(peeked.videos as VideoRow[]);
        setStudents(peeked.students as StudentRow[]);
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
    const [videosRes, studentsRes] = await Promise.all([
      fetch("/api/teacher/videos", { headers: authHeaders, cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetch("/api/teacher/students", { headers: authHeaders, cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
    ]);
    if (!isTeacherVideosCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }
    const nextVideos = Array.isArray(videosRes) ? videosRes : [];
    const nextStudents = Array.isArray(studentsRes) ? studentsRes : [];
    if (!isTeacherVideosCacheGenerationCurrent(generationAtFetchStart)) {
      return;
    }
    setVideos(nextVideos);
    setStudents(nextStudents);
    setTeacherVideosCacheIfCurrent({ videos: nextVideos, students: nextStudents }, generationAtFetchStart);
    setLoading(false);
  }

  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    void load();
  }, []);

  // 재생목록/개별 영상 그룹핑 (관리자 페이지와 동일한 구조를 간소화해서 사용)
  const allVideos = videos;
  const playlistGroups: CourseGroup[] = (() => {
    const byCourse = new Map<string, VideoRow[]>();
    for (const v of allVideos) {
      const cid = v.course_id ?? "__none__";
      if (!byCourse.has(cid)) byCourse.set(cid, []);
      byCourse.get(cid)!.push(v);
    }
    const groups: CourseGroup[] = [];
    byCourse.forEach((vs, courseId) => {
      if (courseId === "__none__") return;
      const title = vs[0]?.courses?.title ?? "기타 영상";
      const courseSortOrder = vs[0]?.courses?.sort_order ?? 0;
      groups.push({
        courseId,
        courseTitle: title,
        courseSortOrder,
        videos: sortVideosInCourseDefaultOrder(vs),
      });
    });
    groups.sort(
      (a, b) => a.courseSortOrder - b.courseSortOrder || a.courseTitle.localeCompare(b.courseTitle)
    );
    return groups;
  })();
  const playlistGroupsMain = playlistGroups.filter((g) =>
    Boolean(g.videos[0]?.courses?.playlist_id)
  );
  const playlistGroupsOther = playlistGroups.filter((g) => !g.videos[0]?.courses?.playlist_id);
  const playlistGroupsForPlaylistTab =
    playlistGroupsMain.length > 0 ? playlistGroupsMain : playlistGroups;
  const coverSourceGroups = playlistGroups.filter(
    (g): g is CourseGroup & { courseId: string } => g.courseId != null
  );
  const standaloneVideos = allVideos.filter((v) => !v.course_id);

  async function runVideoImportFromUrl(url: string, optionalTitle: string) {
    setMessage(null);
    const videoId = extractYoutubeVideoId(url);
    if (!videoId) {
      setMessage({ type: "error", text: "유효한 YouTube URL을 입력해 주세요." });
      return false;
    }
    let title = optionalTitle.trim();
    if (!title) {
      try {
        const res = await fetch("/api/youtube-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = await res.json();
        if (res.ok && data.title) title = data.title as string;
      } catch {
        // ignore
      }
    }
    if (!title) title = `영상 ${videoId}`;
    if (!accessToken) return false;
    setSubmitLoading(true);
    try {
      const res = await fetch("/api/teacher/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ url, video_id: videoId, title }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "등록에 실패했습니다." });
        return false;
      }
      setMessage({ type: "success", text: "영상이 등록되었습니다." });
      refreshListsAfterMutation();
      return true;
    } finally {
      setSubmitLoading(false);
    }
  }

  async function runPlaylistImportFromUrl(url: string, courseTitle: string) {
    setPlaylistMessage(null);
    if (!url.trim()) {
      setPlaylistMessage({ type: "error", text: "재생목록 URL을 입력해 주세요." });
      return false;
    }
    if (!accessToken) return false;
    setPlaylistLoading(true);
    try {
      const res = await fetch("/api/teacher/import-playlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          playlist_url: url.trim(),
          course_title: courseTitle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlaylistMessage({ type: "error", text: data.error || "재생목록 등록에 실패했습니다." });
        return false;
      }
      setPlaylistMessage({
        type: "success",
        text: `${data.courseTitle ?? "재생목록"}이(가) 등록되었습니다. (새 영상 ${data.added}개, 기존 ${data.skipped}개)`,
      });
      refreshListsAfterMutation();
      return true;
    } finally {
      setPlaylistLoading(false);
    }
  }

  function openImportMeta(kind: "playlist" | "video", url: string) {
    setImportMetaUrl(url);
    setImportMetaTitle("");
    setImportMetaCourseTitle("");
    setImportMetaOpen(kind);
  }

  function onImportBarSubmit() {
    const url = importUrl.trim();
    if (!url) {
      setImportHint("주소를 입력해 주세요.");
      return;
    }
    const videoId = extractYoutubeVideoId(url);
    const playlistId = extractYoutubePlaylistId(url);
    if (!videoId && !playlistId) {
      setImportHint("유효한 YouTube 주소를 입력해 주세요.");
      return;
    }
    setImportHint(null);
    if (videoId && playlistId) {
      setImportKindChoiceOpen(true);
      return;
    }
    if (playlistId) openImportMeta("playlist", url);
    else openImportMeta("video", url);
  }

  async function commitImportMeta() {
    if (!importMetaOpen || !importMetaUrl.trim()) return;
    let ok = false;
    if (importMetaOpen === "video") {
      ok = await runVideoImportFromUrl(importMetaUrl, importMetaTitle);
    } else {
      ok = await runPlaylistImportFromUrl(importMetaUrl, importMetaCourseTitle);
    }
    if (ok) {
      setImportMetaOpen(null);
      setImportUrl("");
      setImportMetaUrl("");
    }
  }

  async function handleAssignSubmit() {
    if (selectedVideoIds.length === 0 || assignStudentIds.length === 0) return;
    if (!accessToken) return;
    setAssignLoading(true);
    setAssignMessage(null);
    try {
      let successCount = 0;
      const errors: string[] = [];
      for (const videoId of selectedVideoIds) {
        for (const studentId of assignStudentIds) {
          const res = await fetch("/api/teacher/assignments", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
            body: JSON.stringify({ student_id: studentId, video_id: videoId }),
          });
          const data = await res.json();
          if (res.ok) successCount += 1;
          else if (data?.error && !errors.includes(data.error)) errors.push(data.error);
        }
      }
      if (successCount > 0) {
        setAssignMessage({ type: "success", text: `선택한 ${selectedVideoIds.length}개 영상을 ${assignStudentIds.length}명에게 배정했습니다. (${successCount}건 추가)${errors.length > 0 ? ` 일부 실패: ${errors.join(", ")}` : ""}` });
        setSelectedVideoIds([]);
        setAssignStudentIds([]);
        setAssignStudentSearch("");
        setAssignModalOpen(false);
        setTimeout(() => setAssignMessage(null), 3000);
        refreshListsAfterMutation();
      } else {
        setAssignMessage({ type: "error", text: errors[0] || "배정에 실패했습니다." });
      }
    } finally {
      setAssignLoading(false);
    }
  }

  if (!mounted) return null;
  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const searchLower = searchTitle.trim().toLowerCase();
  const filterGroups = (groups: CourseGroup[]) =>
    groups
      .map((g) => ({
        ...g,
        videos: searchLower
          ? g.videos.filter((v) => (v.title || "").toLowerCase().includes(searchLower))
          : g.videos,
      }))
      .filter((g) => g.videos.length > 0);

  const filteredPlaylistGroups = filterGroups(playlistGroupsForPlaylistTab);
  const filteredOtherGroups = filterGroups(playlistGroupsOther);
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
  const displayOtherGroupsBase = filteredOtherGroups.map((g) => ({
    ...g,
    videos: sortArray(g.videos, playlistVideoListSort, (v) => v.title, (v) => v.created_at),
  }));
  const displayOtherGroups = sortArray(
    displayOtherGroupsBase,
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
    activeTab === "playlist"
      ? displayPlaylistGroups.flatMap((g) => g.videos)
      : activeTab === "other"
        ? displayOtherGroups.flatMap((g) => g.videos)
        : displayStandaloneVideos;

  function toggleSelectAll() {
    if (displayedVideos.length === 0) return;
    const allSelected = displayedVideos.every((v) => selectedVideoIds.includes(v.id));
    if (allSelected) {
      const idsToUnselect = new Set(displayedVideos.map((v) => v.id));
      setSelectedVideoIds((prev) => prev.filter((id) => !idsToUnselect.has(id)));
    } else {
      setSelectedVideoIds((prev) => [...new Set([...prev, ...displayedVideos.map((v) => v.id)])]);
    }
  }

  function toggleSelectCourse(courseKey: string) {
    const group = filteredPlaylistGroups.find((g) => (g.courseId ?? "__none__") === courseKey);
    if (!group) return;
    const ids = group.videos.map((v) => v.id);
    const allSelected = ids.every((id) => selectedVideoIds.includes(id));
    if (allSelected) {
      setSelectedVideoIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedVideoIds((prev) => [...new Set([...prev, ...ids])]);
    }
  }

  const videoHeroSummary = `재생목록 ${playlistGroups.length}개 · 영상 ${allVideos.length}개`;

  return (
    <div className="staff-page-stack">
      <div className="staff-page-hero-wrap">
        <StaffPageHero title="영상 관리" summary={videoHeroSummary} />
      </div>

      <StaffVideoImportBar
        value={importUrl}
        onChange={(v) => {
          setImportUrl(v);
          if (importHint) setImportHint(null);
        }}
        onSubmit={onImportBarSubmit}
        loading={submitLoading || playlistLoading}
        hint={
          importHint ??
          (message?.type === "error"
            ? message.text
            : playlistMessage?.type === "error"
              ? playlistMessage.text
              : message?.type === "success"
                ? message.text
                : playlistMessage?.type === "success"
                  ? playlistMessage.text
                  : null)
        }
        hintIsError={Boolean(
          importHint || message?.type === "error" || playlistMessage?.type === "error"
        )}
      />

      <Modal open={importKindChoiceOpen} onClose={() => setImportKindChoiceOpen(false)}>
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 className="stu-modal-h">가져오기 방식 선택</h2>
          <p className="stu-modal-sub">주소에 단일 영상과 재생목록이 함께 포함되어 있어요.</p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              className="btn primary sm"
              onClick={() => {
                setImportKindChoiceOpen(false);
                openImportMeta("video", importUrl.trim());
              }}
            >
              이 영상만
            </button>
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                setImportKindChoiceOpen(false);
                openImportMeta("playlist", importUrl.trim());
              }}
            >
              재생목록 전체
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={importMetaOpen != null}
        onClose={() => {
          if (!submitLoading && !playlistLoading) setImportMetaOpen(null);
        }}
        dismissDisabled={submitLoading || playlistLoading}
      >
        <div className="stu-assign-modal stu-assign-modal-md">
          <h2 className="stu-modal-h">
            {importMetaOpen === "playlist" ? "재생목록 가져오기" : "단일 영상 가져오기"}
          </h2>
          {importMetaOpen === "playlist" ? (
            <label className="field mt-4 block">
              <span>강좌 이름 (선택)</span>
              <input
                type="text"
                value={importMetaCourseTitle}
                onChange={(e) => setImportMetaCourseTitle(e.target.value)}
                className="control w-full"
                disabled={playlistLoading}
              />
            </label>
          ) : (
            <label className="field mt-4 block">
              <span>제목 (선택)</span>
              <input
                type="text"
                value={importMetaTitle}
                onChange={(e) => setImportMetaTitle(e.target.value)}
                className="control w-full"
                disabled={submitLoading}
              />
            </label>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="btn ghost sm"
              disabled={submitLoading || playlistLoading}
              onClick={() => setImportMetaOpen(null)}
            >
              취소
            </button>
            <button
              type="button"
              className="btn primary sm"
              disabled={submitLoading || playlistLoading}
              onClick={() => void commitImportMeta()}
            >
              {submitLoading || playlistLoading ? "가져오는 중…" : "가져오기"}
            </button>
          </div>
        </div>
      </Modal>

      <StaffTeacherVideoLibrary
        activeTab={activeTab}
        onTabChange={setActiveTab}
        playlistCount={playlistGroupsForPlaylistTab.length}
        singleCount={standaloneVideos.length}
        otherCount={playlistGroupsOther.length}
        searchTitle={searchTitle}
        onSearchTitleChange={setSearchTitle}
        playlistListSort={playlistListSort}
        onPlaylistListSortChange={setPlaylistListSort}
        singleVideoListSort={singleVideoListSort}
        onSingleVideoListSortChange={setSingleVideoListSort}
        playlistVideoListSort={playlistVideoListSort}
        onPlaylistVideoListSortChange={setPlaylistVideoListSort}
        displayPlaylistGroups={displayPlaylistGroups.filter(
          (g): g is typeof g & { courseId: string } => g.courseId != null
        )}
        displayStandaloneVideos={displayStandaloneVideos}
        displayOtherGroups={displayOtherGroups.filter(
          (g): g is typeof g & { courseId: string } => g.courseId != null
        )}
        coverSourceGroups={coverSourceGroups.map((g) => ({
          courseId: g.courseId,
          courseTitle: g.courseTitle,
          videos: g.videos,
        }))}
        expandedPlaylistCourseKey={expandedPlaylistCourseKey}
        onExpandedPlaylistCourseKeyChange={setExpandedPlaylistCourseKey}
        selectedVideoIds={selectedVideoIds}
        onToggleSelectVideo={(id) =>
          setSelectedVideoIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
          )
        }
        onToggleSelectCourse={toggleSelectCourse}
        onToggleSelectAll={toggleSelectAll}
        displayedVideos={displayedVideos}
        onOpenAssign={() => {
          setAssignMessage(null);
          setAssignModalOpen(true);
        }}
        onAssignVideo={(videoId) => {
          setSelectedVideoIds([videoId]);
          setAssignStudentIds([]);
          setAssignStudentSearch("");
          setAssignMessage(null);
          setAssignModalOpen(true);
        }}
      />      {/* 할당 모달 (선택한 영상을 담당 학생에게 할당) */}
      <Modal open={assignModalOpen} onClose={() => setAssignModalOpen(false)}>
          <div className="stu-assign-modal stu-assign-modal-lg">
            <h3 className="stu-modal-h">
              선택한 영상을 담당 학생에게 할당
            </h3>
            <p className="stu-modal-sub">
              대상: {selectedVideoIds.length}개 영상
            </p>
            <div className="mb-4">
              <input
                type="text"
                value={assignStudentSearch}
                onChange={(e) => setAssignStudentSearch(e.target.value)}
                placeholder="학생 이름으로 검색..."
                className="control sm mb-2 w-full"
              />
              <div className="stu-modal-pick-list">
                {(() => {
                  const q = assignStudentSearch.trim().toLowerCase();
                  const list = q ? students.filter((s) => (s.full_name ?? "").toLowerCase().includes(q)) : students;
                  return list.length === 0 ? (
                    <p className="staff-panel-empty py-2">
                      {q ? "검색 결과가 없습니다." : "담당 학생이 없습니다."}
                    </p>
                  ) : (
                    list.map((s) => (
                      <label key={s.id}>
                        <input
                          type="checkbox"
                          checked={assignStudentIds.includes(s.id)}
                          onChange={() =>
                            setAssignStudentIds((prev) =>
                              prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                            )
                          }
                          className="check"
                        />
                        <span>{s.full_name ?? s.email ?? s.id.slice(0, 8)}</span>
                      </label>
                    ))
                  );
                })()}
              </div>
              {assignStudentIds.length > 0 && (
                <p className="stu-modal-meta mt-1">
                  선택한 학생: {assignStudentIds.length}명
                </p>
              )}
            </div>
            {assignMessage && (
              <p
                className={`mb-4 text-sm ${
                  assignMessage.type === "error"
                    ? "text-red-600 dark:text-red-400"
                    : "text-green-600 dark:text-green-400"
                }`}
              >
                {assignMessage.text}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="btn ghost sm"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleAssignSubmit}
                disabled={assignLoading || assignStudentIds.length === 0}
                className="btn primary sm"
              >
                {assignLoading ? "처리 중..." : "할당"}
              </button>
            </div>
          </div>
      </Modal>
    </div>
  );
}
