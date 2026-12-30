"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/Modal";

type Props = {
  open: boolean;
  studentName: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export default function StudentDeleteModal({ open, studentName, loading, onClose, onConfirm }: Props) {
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (open) setTyped("");
  }, [open, studentName]);

  const canDelete = typed.trim() === studentName.trim() && studentName.trim().length > 0;

  return (
    <Modal open={open} closeOnBackdrop={!loading}>
      <div className="stu-assign-modal">
        <h3 className="stu-modal-h">완전 삭제</h3>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
          <strong className="text-slate-900 dark:text-white">{studentName}</strong> 학생을 삭제합니다.
          배정과 시청 기록도 삭제되며, 계정은 복구할 수 없습니다.
        </p>
        <label className="field">
          <span>학생 이름을 그대로 입력하세요</span>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="학생 이름 입력"
            autoComplete="off"
            disabled={loading}
          />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn ghost sm" disabled={loading} onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn danger-solid sm"
            disabled={!canDelete || loading}
            onClick={onConfirm}
          >
            {loading ? "삭제 중..." : "완전 삭제"}
          </button>
        </div>
      </div>
    </Modal>
  );
}