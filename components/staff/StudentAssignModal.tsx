"use client";

import Modal from "@/components/Modal";
import StudentLibraryAssignBlock, { type LibraryGroupRow } from "@/components/staff/StudentLibraryAssignBlock";

type Props = {
  open: boolean;
  studentName: string;
  showUrlForm: boolean;
  assignUrl: string;
  onAssignUrlChange: (v: string) => void;
  onSubmitUrl: (e: React.FormEvent) => void;
  assignLoading: boolean;
  assignMessage: { type: "error" | "success"; text: string } | null;
  onClose: () => void;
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
};

export default function StudentAssignModal({
  open,
  studentName,
  showUrlForm,
  assignUrl,
  onAssignUrlChange,
  onSubmitUrl,
  assignLoading,
  assignMessage,
  onClose,
  ...libraryProps
}: Props) {
  return (
    <Modal open={open} closeOnBackdrop={!assignLoading}>
      <div className="stu-assign-modal">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h3 className="stu-modal-h mb-0">영상 배정</h3>
          <button type="button" className="btn ghost sm" onClick={onClose} disabled={assignLoading}>
            닫기
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{studentName}</p>
        {showUrlForm && (
          <form onSubmit={onSubmitUrl} className="mb-4 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              <label className="mb-1 block text-sm font-medium">YouTube URL</label>
              <input
                type="url"
                value={assignUrl}
                onChange={(e) => onAssignUrlChange(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="control w-full"
              />
            </div>
            <button type="submit" disabled={assignLoading} className="btn primary sm">
              {assignLoading ? "저장 중..." : "저장"}
            </button>
          </form>
        )}
        {assignMessage && !libraryProps.libraryLoading && (
          <p
            className={
              assignMessage.type === "error"
                ? "mb-2 text-sm text-red-600 dark:text-red-400"
                : "mb-2 text-sm text-green-600 dark:text-green-400"
            }
          >
            {assignMessage.text}
          </p>
        )}
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">등록된 재생목록/동영상</p>
        <StudentLibraryAssignBlock assignMessage={null} {...libraryProps} />
      </div>
    </Modal>
  );
}