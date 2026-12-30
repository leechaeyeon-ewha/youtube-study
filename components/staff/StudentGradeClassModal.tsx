"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/Modal";

const GRADES = ["중1", "중2", "중3", "고1", "고2", "고3"] as const;

type ClassOption = { id: string; title: string };

type Props = {
  open: boolean;
  studentName: string;
  initialGrade: string | null;
  initialClassId: string | null;
  classes: ClassOption[];
  saving: boolean;
  saveError?: string | null;
  onClose: () => void;
  onSave: (grade: string | null, classId: string | null) => void;
};

export default function StudentGradeClassModal({
  open,
  studentName,
  initialGrade,
  initialClassId,
  classes,
  saving,
  saveError,
  onClose,
  onSave,
}: Props) {
  const [grade, setGrade] = useState("");
  const [classId, setClassId] = useState("");

  useEffect(() => {
    if (open) {
      setGrade(initialGrade ?? "");
      setClassId(initialClassId ?? "");
    }
  }, [open, initialGrade, initialClassId]);

  return (
    <Modal open={open} closeOnBackdrop={!saving}>
      <div className="stu-assign-modal">
        <h3 className="stu-modal-h">학년·반 변경</h3>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{studentName}</p>
        <div className="grid gap-4">
          <label className="field">
            <span>학년</span>
            <select
              className="control w-full"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              disabled={saving}
            >
              <option value="">학년 미지정</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>반</span>
            <select
              className="control w-full"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              disabled={saving}
            >
              <option value="">반 없음</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {saveError ? (
          <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
            {saveError}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn ghost sm" disabled={saving} onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn primary sm"
            disabled={saving}
            onClick={() => onSave(grade || null, classId || null)}
          >
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>
    </Modal>
  );
}