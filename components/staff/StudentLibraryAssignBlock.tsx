"use client";

import LoadingSpinner from "@/components/LoadingSpinner";

export interface LibraryVideoRow {
  id: string;
  title: string;
  video_id: string;
}

export interface LibraryGroupRow {
  courseId: string | null;
  courseTitle: string;
  videos: LibraryVideoRow[];
}

type Props = {
  libraryLoading: boolean;
  libraryGroups: LibraryGroupRow[];
  librarySearchTitle: string;
  onLibrarySearchTitleChange: (v: string) => void;
  expandedLibraryCourseKey: string | null;
  onToggleCourseKey: (key: string | null) => void;
  assignPlaylistCourseKey: string | null;
  onAssignPlaylist: (courseKey: string, videoIds: string[]) => void;
  assignFromLibraryVideoId: string | null;
  onAssignVideo: (videoDbId: string) => void;
  assignMessage: { type: "error" | "success"; text: string } | null;
};

export default function StudentLibraryAssignBlock({
  libraryLoading,
  libraryGroups,
  librarySearchTitle,
  onLibrarySearchTitleChange,
  expandedLibraryCourseKey,
  onToggleCourseKey,
  assignPlaylistCourseKey,
  onAssignPlaylist,
  assignFromLibraryVideoId,
  onAssignVideo,
  assignMessage,
}: Props) {
  return (
    <div className="staff-lib-assign">
      {assignMessage && (
        <div
          className={`mx-2 mt-2 rounded px-3 py-2 text-sm ${
            assignMessage.type === "error"
              ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
              : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
          }`}
        >
          {assignMessage.text}
        </div>
      )}
      {libraryLoading ? (
        <div className="flex items-center gap-2 p-4">
          <LoadingSpinner />
          <span className="stu-modal-hint">로딩 중...</span>
        </div>
      ) : libraryGroups.length === 0 ? (
        <p className="staff-cls-expand-muted p-4">
          등록된 재생목록/동영상이 없습니다.
        </p>
      ) : (
        <>
          <div className="staff-lib-assign-sticky">
            <input
              type="text"
              value={librarySearchTitle}
              onChange={(e) => onLibrarySearchTitleChange(e.target.value)}
              placeholder="제목으로 검색..."
              className="control sm w-full"
            />
          </div>
          <ul className="panel-list-rows">
            {libraryGroups
              .map((grp) => {
                const searchLower = librarySearchTitle.trim().toLowerCase();
                const filteredVideos = searchLower
                  ? grp.videos.filter((v) => (v.title || "").toLowerCase().includes(searchLower))
                  : grp.videos;
                return { ...grp, filteredVideos };
              })
              .filter((grp) => grp.filteredVideos.length > 0)
              .map((grp) => {
                const courseKey = grp.courseId ?? "single";
                const isExpanded = expandedLibraryCourseKey === courseKey;
                return (
                  <li key={courseKey}>
                    <div className="staff-lib-assign-course">
                      <button
                        type="button"
                        onClick={() => onToggleCourseKey(isExpanded ? null : courseKey)}
                        className="staff-lib-assign-course-btn"
                      >
                        <span>{grp.courseTitle}</span>
                        <span className="staff-lib-assign-course-meta">
                          {grp.filteredVideos.length}개 · {isExpanded ? "접기" : "펼치기"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={assignPlaylistCourseKey === courseKey}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onAssignPlaylist(courseKey, grp.videos.map((v) => v.id));
                        }}
                        className="btn primary sm shrink-0"
                      >
                        {assignPlaylistCourseKey === courseKey ? "할당 중…" : "재생목록 전체 할당"}
                      </button>
                    </div>
                    {isExpanded && (
                      <ul className="panel-list-rows">
                        {grp.filteredVideos.map((v) => (
                          <li key={v.id} className="staff-lib-assign-video-row">
                            <span className="staff-lib-assign-video-title" title={v.title}>
                              {v.title}
                            </span>
                            <a
                              href={`https://www.youtube.com/watch?v=${v.video_id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 text-xs font-semibold text-[var(--brand-text)] hover:underline"
                            >
                              보기
                            </a>
                            <button
                              type="button"
                              disabled={assignFromLibraryVideoId === v.id}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onAssignVideo(v.id);
                              }}
                              className="btn primary sm shrink-0"
                            >
                              {assignFromLibraryVideoId === v.id ? "할당 중..." : "할당"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
          </ul>
          {librarySearchTitle.trim() &&
            libraryGroups.every((grp) => {
              const searchLower = librarySearchTitle.trim().toLowerCase();
              return !grp.videos.some((v) => (v.title || "").toLowerCase().includes(searchLower));
            }) && (
              <p className="staff-cls-expand-muted p-4">제목에 맞는 영상이 없습니다.</p>
            )}
        </>
      )}
    </div>
  );
}