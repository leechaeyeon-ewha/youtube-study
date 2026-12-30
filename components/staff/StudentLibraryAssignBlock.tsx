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
    <div className="mt-4 max-h-80 overflow-y-auto rounded-lg border-2 border-[var(--ink)] bg-[var(--surface)]">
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
          <span className="text-sm text-slate-500">로딩 중...</span>
        </div>
      ) : libraryGroups.length === 0 ? (
        <p className="p-4 text-sm text-slate-500 dark:text-slate-400">
          등록된 재생목록/동영상이 없습니다.
        </p>
      ) : (
        <>
          <div className="sticky top-0 z-10 border-b border-slate-200 bg-white p-2 dark:border-zinc-600 dark:bg-zinc-800">
            <input
              type="text"
              value={librarySearchTitle}
              onChange={(e) => onLibrarySearchTitleChange(e.target.value)}
              placeholder="제목으로 검색..."
              className="control sm w-full"
            />
          </div>
          <ul className="divide-y divide-slate-200 dark:divide-zinc-600">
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
                    <div className="flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-2.5 dark:bg-zinc-700">
                      <button
                        type="button"
                        onClick={() => onToggleCourseKey(isExpanded ? null : courseKey)}
                        className="flex flex-1 items-center justify-between text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-zinc-600"
                      >
                        <span>{grp.courseTitle}</span>
                        <span className="text-slate-400 dark:text-slate-500">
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
                        className="shrink-0 rounded bg-[var(--brand)] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                      >
                        {assignPlaylistCourseKey === courseKey ? "할당 중…" : "재생목록 전체 할당"}
                      </button>
                    </div>
                    {isExpanded && (
                      <ul className="divide-y divide-slate-100 dark:divide-zinc-700">
                        {grp.filteredVideos.map((v) => (
                          <li key={v.id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span
                              className="min-w-0 truncate text-sm text-slate-800 dark:text-slate-200"
                              title={v.title}
                            >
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
                              className="shrink-0 rounded bg-[var(--brand)] px-2 py-1 text-xs font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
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
              <p className="p-4 text-sm text-slate-500 dark:text-slate-400">제목에 맞는 영상이 없습니다.</p>
            )}
        </>
      )}
    </div>
  );
}