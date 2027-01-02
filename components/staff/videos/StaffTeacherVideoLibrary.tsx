"use client";

import { useMemo } from "react";
import StudentCover from "@/components/student/StudentCover";
import ListSortDropdown from "@/components/ListSortDropdown";
import type { ListSortOption } from "@/lib/listSort";
import {
  buildStaffCourseCoverColorMap,
  formatCourseVideoCount,
  staffCourseCoverClass,
} from "@/lib/staff/staffCourseCoverColors";
import type { StaffVideoLibraryTab } from "@/components/staff/videos/StaffAdminVideoLibrary";
import StaffVideoSelectionBar from "@/components/staff/videos/StaffVideoSelectionBar";
import { formatPlaybackClock } from "@/lib/student/studentCover";

export type TeacherLibraryVideo = {
  id: string;
  title: string;
  video_id: string;
  course_id: string | null;
  created_at?: string | null;
  duration_sec?: number | null;
};

export type TeacherLibraryCourseGroup = {
  courseId: string;
  courseTitle: string;
  videos: TeacherLibraryVideo[];
};

type StaffTeacherVideoLibraryProps = {
  activeTab: StaffVideoLibraryTab;
  onTabChange: (tab: StaffVideoLibraryTab) => void;
  playlistCount: number;
  singleCount: number;
  otherCount: number;
  searchTitle: string;
  onSearchTitleChange: (v: string) => void;
  playlistListSort: ListSortOption;
  onPlaylistListSortChange: (v: ListSortOption) => void;
  singleVideoListSort: ListSortOption;
  onSingleVideoListSortChange: (v: ListSortOption) => void;
  playlistVideoListSort: ListSortOption;
  onPlaylistVideoListSortChange: (v: ListSortOption) => void;
  displayPlaylistGroups: TeacherLibraryCourseGroup[];
  displayStandaloneVideos: TeacherLibraryVideo[];
  displayOtherGroups: TeacherLibraryCourseGroup[];
  coverSourceGroups: TeacherLibraryCourseGroup[];
  expandedPlaylistCourseKey: string | null;
  onExpandedPlaylistCourseKeyChange: (key: string | null) => void;
  selectedVideoIds: string[];
  onToggleSelectVideo: (id: string) => void;
  onToggleSelectCourse: (courseKey: string) => void;
  onToggleSelectAll: () => void;
  displayedVideos: TeacherLibraryVideo[];
  onOpenAssign: () => void;
  onAssignVideo: (videoId: string) => void;
};

export default function StaffTeacherVideoLibrary(props: StaffTeacherVideoLibraryProps) {
  const {
    activeTab,
    onTabChange,
    playlistCount,
    singleCount,
    otherCount,
    searchTitle,
    onSearchTitleChange,
    playlistListSort,
    onPlaylistListSortChange,
    singleVideoListSort,
    onSingleVideoListSortChange,
    playlistVideoListSort,
    onPlaylistVideoListSortChange,
    displayPlaylistGroups,
    displayStandaloneVideos,
    displayOtherGroups,
    coverSourceGroups,
    expandedPlaylistCourseKey,
    onExpandedPlaylistCourseKeyChange,
    selectedVideoIds,
    onToggleSelectVideo,
    onToggleSelectCourse,
    onToggleSelectAll,
    displayedVideos,
    onOpenAssign,
    onAssignVideo,
  } = props;

  const coverColorMap = useMemo(
    () => buildStaffCourseCoverColorMap(coverSourceGroups),
    [coverSourceGroups]
  );

  const listSortValue =
    activeTab === "single" ? singleVideoListSort : playlistListSort;
  const onListSortChange =
    activeTab === "single" ? onSingleVideoListSortChange : onPlaylistListSortChange;
  const showListSort = true;
  const allSelected =
    displayedVideos.length > 0 &&
    displayedVideos.every((v) => selectedVideoIds.includes(v.id));

  const groups =
    activeTab === "playlist"
      ? displayPlaylistGroups
      : activeTab === "other"
        ? displayOtherGroups
        : [];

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
            value={searchTitle}
            onChange={(e) => onSearchTitleChange(e.target.value)}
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

      {activeTab === "single" ? (
        displayStandaloneVideos.length === 0 ? (
          <div className="panel staff-panel-empty p-12">등록된 단일 영상이 없습니다.</div>
        ) : (
          <div
            className={`staff-vid-grid${expandedPlaylistCourseKey ? " staff-vid-grid--expanded" : ""}`}
          >
            {displayStandaloneVideos.map((v) => (
              <div key={v.id} className="staff-vid-row-card">
                <div className="staff-vid-row-head">
                  <input
                    type="checkbox"
                    checked={selectedVideoIds.includes(v.id)}
                    onChange={() => onToggleSelectVideo(v.id)}
                    className="check staff-vid-check"
                  />
                  <div className="staff-vid-pl-body min-w-0">
                    <p className="staff-vid-pl-title" title={v.title}>
                      {v.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => onAssignVideo(v.id)}
                  >
                    배정
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : groups.length === 0 ? (
        <div className="panel staff-panel-empty p-12">목록이 비어 있어요.</div>
      ) : (
        <div
          className={`staff-vid-grid${expandedPlaylistCourseKey ? " staff-vid-grid--expanded" : ""}`}
        >
          {groups.map((group) => {
            const key = group.courseId;
            const expanded = expandedPlaylistCourseKey === key;
            const ids = group.videos.map((v) => v.id);
            const allInGroup =
              ids.length > 0 && ids.every((id) => selectedVideoIds.includes(id));
            const colorClass = staffCourseCoverClass(coverColorMap, key);
            return (
              <div key={key} className="staff-vid-pl-card">
                <div className="staff-vid-pl-head">
                  <input
                    type="checkbox"
                    checked={allInGroup}
                    onChange={() => onToggleSelectCourse(key)}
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
                      onClick={() => onExpandedPlaylistCourseKeyChange(expanded ? null : key)}
                    >
                      <h3 className="staff-vid-pl-title" title={group.courseTitle}>
                        {group.courseTitle}
                      </h3>
                    </button>
                  </div>
                </div>
                {expanded ? (
                  <div className="staff-vid-expand">
                    <div className="staff-vid-expand-sort">
                      <ListSortDropdown
                        value={playlistVideoListSort}
                        onChange={onPlaylistVideoListSortChange}
                      />
                    </div>
                    {group.videos.map((v) => (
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
                        {v.duration_sec != null && v.duration_sec > 0 ? (
                          <span className="staff-vid-dur">{formatPlaybackClock(v.duration_sec)}</span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <StaffVideoSelectionBar selectedCount={selectedVideoIds.length}>
        <button type="button" onClick={onOpenAssign} className="btn primary sm">
          선택 항목 배정
        </button>
      </StaffVideoSelectionBar>
    </section>
  );
}