"use client";

import { useMemo } from "react";
import StudentCover from "@/components/student/StudentCover";
import ListSortDropdown from "@/components/ListSortDropdown";
import type { ListSortOption } from "@/lib/listSort";
import {
  buildPlaylistCoverColorMap,
  coverShortTitle,
  getPlaylistCoverColorClass,
} from "@/lib/student/studentCover";
import { courseTagFromTitle } from "@/components/staff/videos/staffVideoAggregates";
import type { StaffVideoLibraryTab } from "@/components/staff/videos/StaffAdminVideoLibrary";
import StaffVideoSelectionBar from "@/components/staff/videos/StaffVideoSelectionBar";

export type TeacherLibraryVideo = {
  id: string;
  title: string;
  video_id: string;
  course_id: string | null;
  created_at?: string | null;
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
    () =>
      buildPlaylistCoverColorMap(
        [...displayPlaylistGroups, ...displayOtherGroups].map((g) => ({ id: g.courseId }))
      ),
    [displayPlaylistGroups, displayOtherGroups]
  );

  const groups =
    activeTab === "playlist"
      ? displayPlaylistGroups
      : activeTab === "other"
        ? displayOtherGroups
        : [];

  return (
    <section className="staff-vid-lib">
      <div className="staff-vid-toolbar">
        <div className="seg min-w-0" role="group" aria-label="영상 유형">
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
        <input
          type="search"
          value={searchTitle}
          onChange={(e) => onSearchTitleChange(e.target.value)}
          placeholder="제목으로 검색"
          className="control sm staff-vid-search"
        />
      </div>

      {activeTab !== "single" ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="staff-assign-toolbar-label">재생목록</span>
          <ListSortDropdown value={playlistListSort} onChange={onPlaylistListSortChange} />
          <span className="staff-assign-toolbar-label">목록 내 영상</span>
          <ListSortDropdown value={playlistVideoListSort} onChange={onPlaylistVideoListSortChange} />
        </div>
      ) : (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="staff-assign-toolbar-label">단일 영상</span>
          <ListSortDropdown value={singleVideoListSort} onChange={onSingleVideoListSortChange} />
        </div>
      )}

      {displayedVideos.length > 0 ? (
        <label className="staff-videos-check-label mb-3 block">
          <input
            type="checkbox"
            checked={
              displayedVideos.length > 0 &&
              displayedVideos.every((v) => selectedVideoIds.includes(v.id))
            }
            onChange={onToggleSelectAll}
            className="check"
          />
          전체 선택
        </label>
      ) : null}

      {activeTab === "single" ? (
        displayStandaloneVideos.length === 0 ? (
          <div className="panel staff-panel-empty p-12">등록된 단일 영상이 없습니다.</div>
        ) : (
          <div className="staff-vid-grid">
            {displayStandaloneVideos.map((v) => (
              <div key={v.id} className="staff-vid-row-card">
                <div className="staff-vid-row-head">
                  <input
                    type="checkbox"
                    checked={selectedVideoIds.includes(v.id)}
                    onChange={() => onToggleSelectVideo(v.id)}
                    className="check"
                  />
                  <div className="staff-vid-pl-body min-w-0">
                    <p className="staff-vid-pl-title">{v.title}</p>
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
        <div className="staff-vid-grid">
          {groups.map((group) => {
            const key = group.courseId;
            const expanded = expandedPlaylistCourseKey === key;
            const ids = group.videos.map((v) => v.id);
            const allSelected = ids.length > 0 && ids.every((id) => selectedVideoIds.includes(id));
            const colorClass = getPlaylistCoverColorClass(coverColorMap, key);
            return (
              <div key={key} className="staff-vid-pl-card">
                <div className="staff-vid-pl-head">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => onToggleSelectCourse(key)}
                    className="check"
                  />
                  <StudentCover
                    colorClass={colorClass}
                    tag={courseTagFromTitle(group.courseTitle)}
                    shortTitle={coverShortTitle(group.courseTitle, 12)}
                    titlePlacement="hidden"
                  />
                  <div className="staff-vid-pl-body">
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() => onExpandedPlaylistCourseKeyChange(expanded ? null : key)}
                    >
                      <h3 className="staff-vid-pl-title">{group.courseTitle}</h3>
                      <p className="staff-vid-pl-meta">영상 {group.videos.length}개</p>
                    </button>
                  </div>
                </div>
                {expanded ? (
                  <div className="staff-vid-expand">
                    {group.videos.map((v) => (
                      <div key={v.id} className="staff-vid-nested-item">
                        <input
                          type="checkbox"
                          checked={selectedVideoIds.includes(v.id)}
                          onChange={() => onToggleSelectVideo(v.id)}
                          className="check"
                        />
                        <span className="staff-vid-nested-title">{v.title}</span>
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