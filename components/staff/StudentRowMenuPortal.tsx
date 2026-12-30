"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { StudentManageRow, StudentMenuAction } from "@/components/staff/StudentManageList";

export type StudentMenuItem = {
  action: StudentMenuAction;
  label: string;
  sub?: string;
  danger?: boolean;
};

type Props = {
  open: boolean;
  anchor: HTMLElement | null;
  student: StudentManageRow;
  items: StudentMenuItem[];
  onClose: () => void;
  onAction: (action: StudentMenuAction, student: StudentManageRow) => void;
};

const MENU_Z = 9999;
/** StaffShell 하단 탭 + 여유 (휴대폰) */
const MOBILE_BOTTOM_RESERVE_PX = 88;

function measureReserveBottom(): number {
  if (typeof window === "undefined") return MOBILE_BOTTOM_RESERVE_PX;
  if (window.matchMedia("(min-width: 1024px)").matches) return 12;
  return MOBILE_BOTTOM_RESERVE_PX;
}

export default function StudentRowMenuPortal({
  open,
  anchor,
  student,
  items,
  onClose,
  onAction,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!open || !anchor || !menuRef.current) {
      setCoords(null);
      return;
    }
    const menuEl = menuRef.current;
    const ar = anchor.getBoundingClientRect();
    const mr = menuEl.getBoundingClientRect();
    const margin = 8;
    const bottomReserve = measureReserveBottom();
    const vw = window.innerWidth;

    let top = ar.bottom + 6;
    if (top + mr.height > window.innerHeight - bottomReserve) {
      const above = ar.top - mr.height - 6;
      if (above >= margin || above > top) top = Math.max(margin, above);
    }

    let left = ar.right - mr.width;
    left = Math.max(margin, Math.min(left, vw - mr.width - margin));
    setCoords({ top, left });
  }, [open, anchor, items]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t)) return;
      if (anchor?.contains(t)) return;
      onClose();
    };
    const onScroll = () => onClose();
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, anchor, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      ref={menuRef}
      className="stu-menu stu-menu--portal"
      role="menu"
      style={{
        position: "fixed",
        top: coords?.top ?? -9999,
        left: coords?.left ?? -9999,
        zIndex: MENU_Z,
        visibility: coords ? "visible" : "hidden",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, idx) => (
        <span key={item.action}>
          {item.danger && idx > 0 ? <hr /> : null}
          <button
            type="button"
            role="menuitem"
            className={item.danger ? "del" : undefined}
            onClick={() => {
              onClose();
              onAction(item.action, student);
            }}
          >
            <span>
              {item.label}
              {item.sub ? <small>{item.sub}</small> : null}
            </span>
          </button>
        </span>
      ))}
    </div>,
    document.body
  );
}