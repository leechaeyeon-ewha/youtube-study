"use client";

import type { ReactNode } from "react";

type StaffVideoSelectionBarProps = {
  selectedCount: number;
  children: ReactNode;
};

export default function StaffVideoSelectionBar({
  selectedCount,
  children,
}: StaffVideoSelectionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div className="staff-vid-selbar" role="region" aria-label="선택한 영상 작업">
      <span className="staff-vid-selbar-count">{selectedCount}개 선택</span>
      <div className="staff-vid-selbar-actions">{children}</div>
    </div>
  );
}