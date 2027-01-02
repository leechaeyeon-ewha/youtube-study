"use client";

import { useId } from "react";
import StaffOverflowMenu, { type StaffOverflowMenuItem } from "@/components/staff/StaffOverflowMenu";

export type StudentManageRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  grade?: string | null;
  class_id?: string | null;
  teacher_id?: string | null;
  is_report_enabled?: boolean;
  report_token?: string | null;
  enrollment_status?: "enrolled" | "withdrawn";
};

export type StudentMenuAction =
  | "assign"
  | "gradeClass"
  | "copyReport"
  | "withdraw"
  | "reEnroll"
  | "delete";

type Props = {
  students: StudentManageRow[];
  emptyMessage: string;
  getClassTitle: (classId: string | null | undefined) => string;
  getTeacherName?: (teacherId: string | null | undefined) => string | null;
  enrollmentTab: "enrolled" | "withdrawn";
  variant: "admin" | "teacher";
  reportToggleUserId: string | null;
  onReportToggle: (studentId: string, current: boolean) => void;
  onMenuAction: (action: StudentMenuAction, student: StudentManageRow) => void;
  actionLoadingId: string | null;
};

function displayName(s: StudentManageRow): string {
  return s.full_name || s.email || s.id.slice(0, 8);
}

function initialChar(name: string): string {
  const t = name.trim();
  return t ? t.charAt(0) : "?";
}

export default function StudentManageList({
  students,
  emptyMessage,
  getClassTitle,
  getTeacherName,
  enrollmentTab,
  variant,
  reportToggleUserId,
  onReportToggle,
  onMenuAction,
  actionLoadingId,
}: Props) {
  const listId = useId();

  if (students.length === 0) {
    return <div className="stu-empty">{emptyMessage}</div>;
  }

  const menuItems = (s: StudentManageRow): StaffOverflowMenuItem[] => {
    const items: StaffOverflowMenuItem[] = [
      {
        id: "assign",
        label: "영상 배정",
        section: "primary",
        onClick: () => onMenuAction("assign", s),
      },
      {
        id: "gradeClass",
        label: "학년·반 변경",
        section: "primary",
        onClick: () => onMenuAction("gradeClass", s),
      },
    ];
    if (s.report_token) {
      items.push({
        id: "copyReport",
        label: "리포트 링크 복사",
        section: "primary",
        onClick: () => onMenuAction("copyReport", s),
      });
    }
    if (variant === "admin") {
      if (enrollmentTab === "enrolled") {
        items.push({
          id: "withdraw",
          label: "퇴원 처리",
          sub: "기록은 남고 목록에서만 빠져요",
          section: "primary",
          onClick: () => onMenuAction("withdraw", s),
        });
      } else {
        items.push({
          id: "reEnroll",
          label: "재원 복귀",
          section: "primary",
          onClick: () => onMenuAction("reEnroll", s),
        });
      }
      items.push({
        id: "delete",
        label: "완전 삭제",
        sub: "이름을 입력해야 지워져요",
        section: "danger",
        danger: true,
        onClick: () => onMenuAction("delete", s),
      });
    }
    return items;
  };

  const renderMenuButton = (s: StudentManageRow) => (
    <div className="staff-overflow-wrap" onClick={(e) => e.stopPropagation()}>
      <StaffOverflowMenu
        ariaLabel={`${displayName(s)} 관리 메뉴`}
        items={menuItems(s).map((item) => ({
          ...item,
          disabled: item.disabled || actionLoadingId === s.id,
        }))}
      />
    </div>
  );

  const reportCell = (s: StudentManageRow) => (
    <button
      type="button"
      role="switch"
      aria-checked={s.is_report_enabled ?? false}
      aria-label={`${displayName(s)} 리포트 공유`}
      disabled={reportToggleUserId === s.id}
      onClick={(e) => {
        e.stopPropagation();
        onReportToggle(s.id, s.is_report_enabled ?? false);
      }}
      className="sw stu-report-sw"
    />
  );

  return (
    <>
      <div className="stu-table-wrap" aria-labelledby={listId}>
        <table className="stu-tbl">
          <thead>
            <tr>
              <th scope="col">학생</th>
              <th scope="col">반</th>
              {variant === "admin" ? <th scope="col">담당 강사</th> : null}
              <th scope="col">리포트 공유</th>
              <th scope="col" className="stu-act">
                <span className="sr-only">관리</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const name = displayName(s);
              const classTitle = getClassTitle(s.class_id) || "—";
              const teacher = getTeacherName?.(s.teacher_id) ?? null;
              return (
                <tr key={s.id}>
                  <td>
                    <div className="stu-who">
                      <span className="av" aria-hidden>
                        {initialChar(name)}
                      </span>
                      <div>
                        <b>{name}</b>
                        {s.grade ? <small>{s.grade}</small> : null}
                      </div>
                    </div>
                  </td>
                  <td>{classTitle}</td>
                  {variant === "admin" ? (
                    <td className="text-sm text-slate-600 dark:text-slate-400">{teacher || "배정 전"}</td>
                  ) : null}
                  <td>{reportCell(s)}</td>
                  <td className="stu-act">{renderMenuButton(s)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="stu-cards" id={listId}>
        {students.map((s) => {
          const name = displayName(s);
          const classTitle = getClassTitle(s.class_id) || "반 없음";
          const teacher = variant === "admin" ? getTeacherName?.(s.teacher_id) : null;
          return (
            <article key={s.id} className="stu-card">
              <div className="stu-card-top">
                <div className="stu-who min-w-0">
                  <span className="av" aria-hidden>
                    {initialChar(name)}
                  </span>
                  <div className="min-w-0">
                    <b className="truncate">{name}</b>
                    {s.grade ? <small>{s.grade}</small> : null}
                  </div>
                </div>
                {renderMenuButton(s)}
              </div>
              <p className="stu-card-meta">
                {classTitle}
                {teacher ? ` · 강사 ${teacher}` : variant === "admin" ? " · 강사 배정 전" : ""}
              </p>
              <div className="stu-card-report">
                <span>리포트 공유</span>
                {reportCell(s)}
              </div>
            </article>
          );
        })}
      </div>

    </>
  );
}