"use client";

import { useMemo } from "react";
import StudentCover from "@/components/student/StudentCover";
import ListSortDropdown from "@/components/ListSortDropdown";
import type { ListSortOption } from "@/lib/listSort";
import { formatPlaybackClock } from "@/lib/student/studentCover";
import {
  buildStaffCourseCoverColorMap,
  formatCourseVideoCount,
  staffCourseCoverClass,
} from "@/lib/staff/staffCourseCoverColors";
import { getThumbnailUrl } from "@/lib/youtube";
import {
  getCoursePreventSkipAggregate,
  getPlaylistSettingChips,
} from "@/components/staff/videos/staffVideoAggregates";
import StaffOverflowMenu from "@/components/staff/StaffOverflowMenu";
import StaffVideoOverflowMenu, {
  type StaffVideoMenuItem,
} from "@/components/staff/videos/StaffVideoOverflowMenu";
import StaffVideoSelectionBar from "@/components/staff/videos/StaffVideoSelectionBar";

export type AdminLibraryVideo = {
  id: string;
  title: string;
  video_id: string;
  course_id?: string | null;
  is_visible?: boolean | null;
  is_weekly_assignment?: boolean | null;
  prevent_skip_default?: boolean | null;
  sort_order?: number;
  created_at?: string | null;
  duration_sec?: number | null;
};

export type AdminLibraryCourseGroup = {
  courseId: string | null;
  courseTitle: string;
  courseSortOrder: number;
  videos: AdminLibraryVideo[];
};

export type StaffVideoLibraryTab = "playlist" | "single" | "other";

type StaffAdminVideoLibraryProps = {
  activeTab: StaffVideoLibraryTab;
  onTabChange: (tab: StaffVideoLibraryTab) => void;
  playlistCount: number;
  singleCount: number;
  otherCount: number;
  videoSearchTitle: string;
  onVideoSearchTitleChange: (v: string) => void;
  playlistListSort: ListSortOption;
  onPlaylistListSortChange: (v: ListSortOption) => void;
  singleVideoListSort: ListSortOption;
  onSingleVideoListSortChange: (v: ListSortOption) => void;
  playlistVideoListSort: ListSortOption;
  onPlaylistVideoListSortChange: (v: ListSortOption) => void;
  loading: boolean;
  displayPlaylistGroups: AdminLibraryCourseGroup[];
  displayStandaloneVideos: AdminLibraryVideo[];
  displayOtherGroups: AdminLibraryCourseGroup[];
  filteredPlaylistGroups: AdminLibraryCourseGroup[];
  expandedCourseId: string | null;
  onExpandedCourseIdChange: (id: string | null) => void;
  selectedVideoIds: string[];
  onToggleSelectVideo: (id: string) => void;
  onToggleSelectCourse: (courseId: string | null) => void;
  onToggleSelectAll: () => void;
  displayedVideos: AdminLibraryVideo[];
  fullySelectedPlaylists: { courseId: string; courseTitle: string }[];
  deleteLoading: boolean;
  reorderLoading: string | null;
  preventSkipToggleCourseKey: string | null;
  preventSkipToggleVideoId: string | null;
  refreshTitlesLoading: boolean;
  refreshDurationsLoading: boolean;
  onRefreshAllTitles: () => void;
  onRefreshAllDurations: () => void;
  onOpenAssign: () => void;
  onOpenSettings: () => void;
  onBulkHidePlaylists: (targets: { courseId: string; courseTitle: string }[]) => void;
  onBulkHideVideos: () => void;
  moveCourseUp: (groupIndex: number) => void;
  moveCourseDown: (groupIndex: number) => void;
  moveVideoUp: (courseId: string | null, videoIndex: number) => void;
  moveVideoDown: (courseId: string | null, videoIndex: number) => void;
  onConfirmHidePlaylist: (courseId: string, courseTitle: string) => void;
  onOpenAddVideoToCourse: (courseId: string, courseTitle: string, videos: AdminLibraryVideo[]) => void;
  onOpenCourseAssignees: (courseTitle: string, videoIds: string[]) => void;
  onToggleCoursePreventSkip: (courseKey: string | null, videos: AdminLibraryVideo[]) => void;
  onAssignSingleVideo: (videoId: string) => void;
  onToggleVideoPreventSkip: (videoId: string, current: boolean | null | undefined) => void;
  onOpenVideoDetail: (videoId: string, title: string) => void;
  onConfirmHideVideo: (id: string) => void;
  bulkMessage: { type: "error" | "success"; text: string } | null;
  refreshTitlesMessage: { type: "error" | "success"; text: string } | null;
  refreshDurationsMessage: { type: "error" | "success"; text: string } | null;
  /** 표지 색 — 검색/탭과 무관하게 전체 강좌 기준 */
  coverSourceGroups: AdminLibraryCourseGroup[];
};

function formatDur(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return "—";
  return formatPlaybackClock(sec);
}

export default function StaffAdminVideoLibrary(props: StaffAdminVideoLibraryProps) {
  const {
    activeTab,
    onTabChange,
    playlistCount,
    singleCount,
    otherCount,
    videoSearchTitle,
    onVideoSearchTitleChange,
    playlistListSort,
    onPlaylistListSortChange,
    singleVideoListSort,
    onSingleVideoListSortChange,
    playlistVideoListSort,
    onPlaylistVideoListSortChange,
    loading,
    displayPlaylistGroups,
    displayStandaloneVideos,
    displayOtherGroups,
    filteredPlaylistGroups,
    expandedCourseId,
    onExpandedCourseIdChange,
    selectedVideoIds,
    onToggleSelectVideo,
    onToggleSelectCourse,
    onToggleSelectAll,
    displayedVideos,
    fullySelectedPlaylists,
    deleteLoading,
    reorderLoading,
    preventSkipToggleCourseKey,
    preventSkipToggleVideoId,
    refreshTitlesLoading,
    refreshDurationsLoading,
    onRefreshAllTitles,
    onRefreshAllDurations,
    onOpenAssign,
    onOpenSettings,
    onBulkHidePlaylists,
    onBulkHideVideos,
    moveCourseUp,
    moveCourseDown,
    moveVideoUp,
    moveVideoDown,
    onConfirmHidePlaylist,
    onOpenAddVideoToCourse,
    onOpenCourseAssignees,
    onToggleCoursePreventSkip,
    onAssignSingleVideo,
    onToggleVideoPreventSkip,
    onOpenVideoDetail,
    onConfirmHideVideo,
    bulkMessage,
    refreshTitlesMessage,
    refreshDurationsMessage,
    coverSourceGroups,
  } = props;

  const coverColorMap = useMemo(
    () => buildStaffCourseCoverColorMap(coverSourceGroups),
    [coverSourceGroups]
  );

  const listSortValue =
    activeTab === "single"
      ? singleVideoListSort
      : playlistListSort;
  const onListSortChange =
    activeTab === "single" ? onSingleVideoListSortChange : onPlaylistListSortChange;
  const showListSort = activeTab === "single" || activeTab === "playlist" || activeTab === "other";
  const allSelected =
    displayedVideos.length > 0 &&
    displayedVideos.every((v) => selectedVideoIds.includes(v.id));

  const groupsToRender =
    activeTab === "playlist"
      ? displayPlaylistGroups
      : activeTab === "other"
        ? displayOtherGroups
        : [];

  const emptyMessage =
    videoSearchTitle.trim() &&
    (activeTab === "playlist"
      ? displayPlaylistGroups.length === 0
      : activeTab === "other"
        ? displayOtherGroups.length === 0
        : displayStandaloneVideos.length === 0)
      ? "제목에 맞는 영상이 없습니다."
      : activeTab === "playlist"
        ? "등록된 재생목록이 없습니다."
        : activeTab === "other"
          ? "기타 영상이 없습니다."
          : "등록된 단일 영상이 없습니다.";

  function playlistMenuItems(
    group: AdminLibraryCourseGroup,
    groupIndex: number,
    sourceGroup: AdminLibraryCourseGroup
  ): StaffVideoMenuItem[] {
    const courseKey = group.courseId ?? "__none__";
    const courseBusy = group.courseId && reorderLoading === `course-${group.courseId}`;
    const ids = group.videos.map((v) => v.id);
    const preventState = getCoursePreventSkipAggregate(group.videos);
    const items: StaffVideoMenuItem[] = [
      {
        id: "assignees",
        label: "배정된 학생 보기",
        section: "primary",
        onClick: () => onOpenCourseAssignees(group.courseTitle, ids),
      },
    ];
    if (group.courseId) {
      items.push(
        {
          id: "add",
          label: "영상 추가",
          section: "primary",
          onClick: () =>
            onOpenAddVideoToCourse(group.courseId as string, group.courseTitle, group.videos),
        },
        {
          id: "skip",
          label:
            preventSkipToggleCourseKey === courseKey
              ? "스킵 방지 변경 중…"
              : preventState === "on"
                ? "스킵 방지 모두 끄기"
                : "스킵 방지 모두 켜기",
          section: "primary",
          disabled: preventSkipToggleCourseKey === courseKey || !!courseBusy,
          onClick: () => onToggleCoursePreventSkip(group.courseId, group.videos),
        },
        {
          id: "up",
          label: "재생목록 위로",
          section: "reorder",
          disabled: groupIndex <= 0 || !!courseBusy,
          onClick: () => moveCourseUp(groupIndex),
        },
        {
          id: "down",
          label: "재생목록 아래로",
          section: "reorder",
          disabled:
            groupIndex < 0 || groupIndex >= filteredPlaylistGroups.length - 1 || !!courseBusy,
          onClick: () => moveCourseDown(groupIndex),
        },
        {
          id: "del",
          label: "재생목록 삭제",
          section: "danger",
          danger: true,
          disabled: deleteLoading,
          onClick: () => onConfirmHidePlaylist(group.courseId as string, group.courseTitle),
        }
      );
    }
    return items;
  }

  function videoMenuItems(
    v: AdminLibraryVideo,
    courseId: string | null,
    videoIndex: number,
    sourceVideos: AdminLibraryVideo[]
  ): StaffVideoMenuItem[] {
    const videoBusy = reorderLoading === `video-${v.id}`;
    return [
      {
        id: "assign",
        label: "배정",
        section: "primary",
        onClick: () => onAssignSingleVideo(v.id),
      },
      {
        id: "skip",
        label:
          preventSkipToggleVideoId === v.id
            ? "변경 중…"
            : (v.prevent_skip_default ?? true)
              ? "스킵 방지 OFF"
              : "스킵 방지 ON",
        section: "primary",
        disabled: preventSkipToggleVideoId === v.id,
        onClick: () => onToggleVideoPreventSkip(v.id, v.prevent_skip_default),
      },
      {
        id: "detail",
        label: "배정 현황",
        section: "primary",
        onClick: () => onOpenVideoDetail(v.id, v.title),
      },
      {
        id: "up",
        label: "위로",
        section: "reorder",
        disabled: videoIndex <= 0 || !!videoBusy,
        onClick: () => moveVideoUp(courseId, videoIndex),
      },
      {
        id: "down",
        label: "아래로",
        section: "reorder",
        disabled: videoIndex >= sourceVideos.length - 1 || videoIndex < 0 || !!videoBusy,
        onClick: () => moveVideoDown(courseId, videoIndex),
      },
      {
        id: "del",
        label: "삭제",
        section: "danger",
        danger: true,
        onClick: () => onConfirmHideVideo(v.id),
      },
    ];
  }

  return (
    <section
      className={`staff-vid-lib${selectedVideoIds.length > 0 ? " staff-vid-lib--sel" : ""}`}
    >
      <div className="staff-vid-toolbar">
        <div className="staff-vid-toolbar-line staff-vid-toolbar-line-tabs">
          <div className="seg staff-vid-seg" role="group" aria-label="영상 유형">
            <button
              type="button"
              aria-pressed={activeTab === "playlist"}
              onClick={() => onTabChange("playlist")}
            >
              재생목록 {playlistCount}
            </button>
            <button
              type="button"
              aria-pressed={activeTab === "single"}
              onClick={() => onTabChange("single")}
            >
              단일 영상 {singleCount}
            </button>
            <button
              type="button"
              aria-pressed={activeTab === "other"}
              onClick={() => onTabChange("other")}
            >
              기타 영상 {otherCount}
            </button>
          </div>
        </div>
        <div className="staff-vid-toolbar-line staff-vid-toolbar-line-search">
          <input
            type="search"
            value={videoSearchTitle}
            onChange={(e) => onVideoSearchTitleChange(e.target.value)}
            placeholder="제목으로 검색"
            className="control sm staff-vid-search"
          />
          <div className="staff-vid-toolbar-end">
            {showListSort ? (
              <ListSortDropdown
                className="control sm staff-sort-select staff-vid-sort-desktop"
                value={listSortValue}
                onChange={onListSortChange}
              />
            ) : null}
            <StaffOverflowMenu
              ariaLabel="목록 도구"
              items={[
                {
                  id: "titles",
                  label: refreshTitlesLoading ? "업데이트 중…" : "제목 일괄 업데이트",
                  disabled: refreshTitlesLoading,
                  onClick: onRefreshAllTitles,
                },
                {
                  id: "durations",
                  label: refreshDurationsLoading ? "가져오는 중…" : "길이 일괄 가져오기",
                  disabled: refreshDurationsLoading,
                  onClick: onRefreshAllDurations,
                },
              ]}
            />
          </div>
        </div>
        {displayedVideos.length > 0 ? (
          <div className="staff-vid-toolbar-line staff-vid-toolbar-line-sub">
            <label className="staff-videos-check-label staff-vid-select-all">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleSelectAll}
                className="check staff-vid-check"
              />
              전체 선택
            </label>
            {showListSort ? (
              <ListSortDropdown
                className="control sm staff-sort-select staff-vid-sort-mobile"
                value={listSortValue}
                onChange={onListSortChange}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {refreshTitlesMessage ? (
        <p
          className={`mb-3 text-sm ${refreshTitlesMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}
        >
          {refreshTitlesMessage.text}
        </p>
      ) : null}
      {refreshDurationsMessage ? (
        <p
          className={`mb-3 text-sm ${refreshDurationsMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}
        >
          {refreshDurationsMessage.text}
        </p>
      ) : null}
      {bulkMessage ? (
        <p
          className={`mb-3 text-sm ${bulkMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}
        >
          {bulkMessage.text}
        </p>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent" />
        </div>
      ) : activeTab === "single" ? (
        displayStandaloneVideos.length === 0 ? (
          <div className="panel staff-panel-empty p-12">{emptyMessage}</div>
        ) : (
          <div
            className={`staff-vid-grid${expandedCourseId ? " staff-vid-grid--expanded" : ""}`}
          >
            {displayStandaloneVideos.map((v) => {
              const standaloneGroup = displayStandaloneVideos;
              const videoIndex = standaloneGroup.findIndex((vv) => vv.id === v.id);
              return (
                <div key={v.id} className="staff-vid-row-card">
                  <div className="staff-vid-row-head">
                    <input
                      type="checkbox"
                      checked={selectedVideoIds.includes(v.id)}
                      onChange={() => onToggleSelectVideo(v.id)}
                      className="check mt-1"
                    />
                    <div className="staff-videos-thumb">
                      <img src={getThumbnailUrl(v.video_id)} alt="" loading="lazy" />
                    </div>
                    <div className="staff-vid-pl-body min-w-0">
                      <p className="staff-vid-pl-title" title={v.title}>
                        {v.title}
                      </p>
                      <p className="staff-vid-pl-meta">{formatDur(v.duration_sec)}</p>
                    </div>
                    <div className="staff-vid-pl-menu">
                      <StaffVideoOverflowMenu
                        ariaLabel={`${v.title} 메뉴`}
                        items={videoMenuItems(v, null, videoIndex, standaloneGroup)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : groupsToRender.length === 0 ? (
        <div className="panel staff-panel-empty p-12">{emptyMessage}</div>
      ) : (
        <div
          className={`staff-vid-grid${expandedCourseId ? " staff-vid-grid--expanded" : ""}`}
        >
          {groupsToRender.map((group) => {
            const groupIndex = filteredPlaylistGroups.findIndex((g) => g.courseId === group.courseId);
            const sourceGroup = filteredPlaylistGroups[groupIndex] ?? group;
            const ids = group.videos.map((v) => v.id);
            const allInGroupSelected =
              ids.length > 0 && ids.every((id) => selectedVideoIds.includes(id));
            const isExpanded = expandedCourseId === group.courseId;
            const colorClass = staffCourseCoverClass(coverColorMap, group.courseId);
            const chips = getPlaylistSettingChips(group.videos);

            return (
              <div key={group.courseId ?? "none"} className="staff-vid-pl-card">
                <div className="staff-vid-pl-head">
                  <input
                    type="checkbox"
                    checked={allInGroupSelected}
                    onChange={() => onToggleSelectCourse(group.courseId)}
                    className="check staff-vid-check"
                  />
                  <div className="staff-vid-cover-wrap">
                    <StudentCover
                      colorClass={colorClass}
                      titlePlacement="hidden"
                      className="staff-vid-cover"
                    />
                    <span className="staff-vid-cover-count" aria-hidden>
                      {formatCourseVideoCount(group.videos.length)}
                    </span>
                  </div>
                  <div className="staff-vid-pl-body">
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() =>
                        onExpandedCourseIdChange(isExpanded ? null : group.courseId)
                      }
                    >
                      <h3 className="staff-vid-pl-title" title={group.courseTitle}>
                        {group.courseTitle}
                      </h3>
                    </button>
                    {chips.length > 0 ? (
                      <div className="staff-vid-chips">
                        {chips.map((c) => (
                          <span key={c.label} className={`chip staff-vid-chip is-${c.variant}`}>
                            {c.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="staff-vid-chips-empty">설정 없음</span>
                    )}
                  </div>
                  <div
                    className="staff-vid-pl-menu"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <StaffVideoOverflowMenu
                      ariaLabel={`${group.courseTitle} 메뉴`}
                      items={playlistMenuItems(group, groupIndex, sourceGroup)}
                    />
                  </div>
                </div>
                {isExpanded ? (
                  <div className="staff-vid-expand">
                    <div className="staff-vid-expand-sort">
                      <ListSortDropdown
                        value={playlistVideoListSort}
                        onChange={onPlaylistVideoListSortChange}
                      />
                    </div>
                    {group.videos.map((v) => {
                      const videoIndex = sourceGroup.videos.findIndex((vv) => vv.id === v.id);
                      return (
                        <div key={v.id} className="staff-vid-nested-item">
                          <input
                            type="checkbox"
                            checked={selectedVideoIds.includes(v.id)}
                            onChange={() => onToggleSelectVideo(v.id)}
                            className="check staff-vid-check"
                          />
                          <span className="staff-vid-nested-title" title={v.title}>
                            {v.title}
                          </span>
                          <span className="staff-vid-dur">{formatDur(v.duration_sec)}</span>
                          <StaffVideoOverflowMenu
                            ariaLabel={`${v.title} 메뉴`}
                            items={videoMenuItems(v, group.courseId, videoIndex, sourceGroup.videos)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <StaffVideoSelectionBar selectedCount={selectedVideoIds.length}>
        <button type="button" onClick={onOpenAssign} className="btn primary sm">
          할당
        </button>
        <button type="button" onClick={onOpenSettings} className="btn ghost sm">
          노출/주간 설정
        </button>
        {activeTab !== "single" && fullySelectedPlaylists.length > 0 ? (
          <button
            type="button"
            onClick={() => onBulkHidePlaylists(fullySelectedPlaylists)}
            disabled={deleteLoading}
            className="btn danger sm"
          >
            재생목록 삭제 ({fullySelectedPlaylists.length})
          </button>
        ) : null}
        <button
          type="button"
          onClick={onBulkHideVideos}
          disabled={deleteLoading}
          className="btn danger sm"
        >
          {deleteLoading ? "삭제 중..." : "선택 삭제"}
        </button>
      </StaffVideoSelectionBar>
    </section>
  );
}