"use client";

import { listSortOptionLabel, type ListSortOption } from "@/lib/listSort";

interface ListSortDropdownProps {
  value: ListSortOption;
  onChange: (value: ListSortOption) => void;
  id?: string;
  className?: string;
  /** 학생 강의 목록: 제목 번호 정렬 옵션 포함 */
  studentLectureSort?: boolean;
}

export default function ListSortDropdown({
  value,
  onChange,
  id,
  className = "",
  studentLectureSort = false,
}: ListSortDropdownProps) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value as ListSortOption)}
      aria-label={listSortOptionLabel(value)}
      className={className || "control xs staff-sort-select"}
    >
      {studentLectureSort ? (
        <>
          <option value="lecture-asc">{listSortOptionLabel("lecture-asc")}</option>
          <option value="lecture-desc">{listSortOptionLabel("lecture-desc")}</option>
        </>
      ) : null}
      <option value="">{listSortOptionLabel("")}</option>
      <option value="date-asc">{listSortOptionLabel("date-asc")}</option>
      <option value="date-desc">{listSortOptionLabel("date-desc")}</option>
      <option value="name-asc">{listSortOptionLabel("name-asc")}</option>
      <option value="name-desc">{listSortOptionLabel("name-desc")}</option>
    </select>
  );
}
