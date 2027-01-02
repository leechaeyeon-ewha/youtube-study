"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const STAFF_TABBAR_SELBAR_ROOT_ID = "staff-tabbar-selbar-root";

type StaffVideoSelectionBarProps = {
  selectedCount: number;
  children: ReactNode;
};

export default function StaffVideoSelectionBar({
  selectedCount,
  children,
}: StaffVideoSelectionBarProps) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [useTabbarAnchor, setUseTabbarAnchor] = useState(false);

  useEffect(() => {
    const root = document.getElementById(STAFF_TABBAR_SELBAR_ROOT_ID);
    setHost(root);
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setUseTabbarAnchor(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (selectedCount <= 0) return null;

  const bar = (
    <div
      className={`staff-vid-selbar${useTabbarAnchor ? " staff-vid-selbar--tabbar" : " staff-vid-selbar--desktop"}`}
      role="region"
      aria-label="선택한 영상 작업"
    >
      <span className="staff-vid-selbar-count">{selectedCount}개 선택</span>
      <div className="staff-vid-selbar-actions">{children}</div>
    </div>
  );

  if (useTabbarAnchor && host) {
    return createPortal(bar, host);
  }

  return bar;
}