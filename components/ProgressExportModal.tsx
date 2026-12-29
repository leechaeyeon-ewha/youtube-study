"use client";

import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";

export type ProgressExportModalStudent = {
  id: string;
  full_name: string | null;
  email: string | null;
  class_id?: string | null;
  enrollment_status?: "enrolled" | "withdrawn";
};

export type ProgressExportModalClass = {
  id: string;
  title: string;
};

type TargetMode = "class" | "student" | "all";

type Props = {
  open: boolean;
  onClose: () => void;
  role: "admin" | "teacher";
  students: ProgressExportModalStudent[];
  classes: ProgressExportModalClass[];
  accessToken: string | null;
};

function studentLabel(s: ProgressExportModalStudent): string {
  return s.full_name ?? s.email ?? s.id;
}

function eligibleStudents(students: ProgressExportModalStudent[], includeWithdrawn: boolean) {
  if (includeWithdrawn) return students;
  return students.filter((s) => (s.enrollment_status ?? "enrolled") === "enrolled");
}

export default function ProgressExportModal({
  open,
  onClose,
  role,
  students,
  classes,
  accessToken,
}: Props) {
  const [includeWithdrawn, setIncludeWithdrawn] = useState(false);
  const [targetMode, setTargetMode] = useState<TargetMode>("class");
  const [classIds, setClassIds] = useState<string[]>([]);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(
    null
  );

  const pool = useMemo(
    () => eligibleStudents(students, includeWithdrawn),
    [students, includeWithdrawn]
  );

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    setStudentSearch("");
    setClassIds([]);
    setStudentIds([]);
    setTargetMode("class");
    setIncludeWithdrawn(false);
  }, [open]);

  useEffect(() => {
    setClassIds((prev) => prev.filter((id) => pool.some((s) => s.class_id === id)));
    setStudentIds((prev) => prev.filter((id) => pool.some((s) => s.id === id)));
  }, [pool]);

  const searchLower = studentSearch.trim().toLowerCase();
  const studentListFiltered = useMemo(() => {
    if (!searchLower) return pool;
    return pool.filter(
      (s) =>
        (s.full_name ?? "").toLowerCase().includes(searchLower) ||
        (s.email ?? "").toLowerCase().includes(searchLower)
    );
  }, [pool, searchLower]);

  const allPoolSelected =
    pool.length > 0 && pool.every((s) => studentIds.includes(s.id));

  function toggleClass(id: string) {
    setClassIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleStudent(id: string) {
    setStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleSelectAllStudents() {
    if (allPoolSelected) {
      setStudentIds([]);
    } else {
      setStudentIds(pool.map((s) => s.id));
    }
  }

  async function handleDownload() {
    setMessage(null);
    if (!accessToken) {
      setMessage({ type: "error", text: "로그인이 필요합니다." });
      return;
    }

    const apiPath =
      role === "admin" ? "/api/admin/progress-export" : "/api/teacher/progress-export";

    const body: Record<string, unknown> = { includeWithdrawn };
    if (targetMode === "all") {
      body.selectAll = true;
    } else if (targetMode === "class") {
      if (classIds.length === 0) {
        setMessage({ type: "error", text: "반을 하나 이상 선택해 주세요." });
        return;
      }
      body.classIds = classIds;
    } else {
      if (studentIds.length === 0) {
        setMessage({ type: "error", text: "학생을 한 명 이상 선택해 주세요." });
        return;
      }
      body.studentIds = studentIds;
    }

    setLoading(true);
    try {
      const res = await fetch(apiPath, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMessage({ type: "error", text: data.error || "다운로드에 실패했습니다." });
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const utfMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      if (!utfMatch) {
        setMessage({
          type: "error",
          text: "서버 파일명을 받지 못했습니다. 다시 시도해 주세요.",
        });
        return;
      }
      let filename: string;
      try {
        filename = decodeURIComponent(utfMatch[1]);
      } catch {
        setMessage({ type: "error", text: "파일명을 해석하지 못했습니다." });
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage({ type: "success", text: "다운로드가 시작되었습니다." });
    } catch {
      setMessage({ type: "error", text: "다운로드 중 오류가 발생했습니다." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
        <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">
          진도율 엑셀 다운로드
        </h3>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
          선택한 학생의 배정 영상별 시청률·완료 상태를 내려받습니다. 숨김 처리된 영상은 제외됩니다.
        </p>

        <label className="mb-4 flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeWithdrawn}
            onChange={(e) => setIncludeWithdrawn(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          퇴원생 포함
        </label>

        <div className="mb-4 flex flex-wrap gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="exportTarget"
              checked={targetMode === "class"}
              onChange={() => setTargetMode("class")}
              className="text-indigo-600"
            />
            반으로 선택
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="exportTarget"
              checked={targetMode === "student"}
              onChange={() => setTargetMode("student")}
              className="text-indigo-600"
            />
            학생 선택
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="exportTarget"
              checked={targetMode === "all"}
              onChange={() => setTargetMode("all")}
              className="text-indigo-600"
            />
            {role === "admin" ? "재원생 전체" : "담당 재원생 전체"}
          </label>
        </div>

        {targetMode === "class" && (
          <div className="mb-4 max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
            {classes.length === 0 ? (
              <p className="py-2 text-center text-sm text-slate-500 dark:text-zinc-400">
                등록된 반이 없습니다.
              </p>
            ) : (
              classes.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    checked={classIds.includes(c.id)}
                    onChange={() => toggleClass(c.id)}
                    className="rounded text-indigo-600"
                  />
                  <span className="text-sm">{c.title}</span>
                </label>
              ))
            )}
          </div>
        )}

        {targetMode === "student" && (
          <div className="mb-4">
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="학생 이름으로 검색..."
              className="mb-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
            />
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSelectAllStudents}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {allPoolSelected ? "전체 해제" : "전체 선택"}
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                선택 {studentIds.length}명 / 대상 {pool.length}명
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
              {studentListFiltered.length === 0 ? (
                <p className="py-2 text-center text-sm text-slate-500 dark:text-zinc-400">
                  {searchLower ? "검색 결과가 없습니다." : "학생이 없습니다."}
                </p>
              ) : (
                studentListFiltered.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 py-1">
                    <input
                      type="checkbox"
                      checked={studentIds.includes(s.id)}
                      onChange={() => toggleStudent(s.id)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-sm">{studentLabel(s)}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        {targetMode === "all" && (
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
            {includeWithdrawn
              ? `전체 ${pool.length}명(퇴원생 포함)의 배정을 내려받습니다.`
              : `재원생 ${pool.length}명의 배정을 내려받습니다.`}
          </p>
        )}

        {message && (
          <p
            className={`mb-4 text-sm ${
              message.type === "error"
                ? "text-red-600 dark:text-red-400"
                : "text-green-600 dark:text-green-400"
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:bg-zinc-700 dark:text-slate-200"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "준비 중..." : "다운로드"}
          </button>
        </div>
      </div>
    </Modal>
  );
}