"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export type StaffOverflowMenuItem = {
  id: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** primary(기본) | reorder(위/아래) | danger(삭제) — 섹션 사이 구분선 */
  section?: "primary" | "reorder" | "danger";
  sub?: string;
};

type StaffOverflowMenuProps = {
  items: StaffOverflowMenuItem[];
  ariaLabel?: string;
};

function useIsMobileSheet(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return mobile;
}

function sectionOrder(section: StaffOverflowMenuItem["section"]): number {
  if (section === "reorder") return 1;
  if (section === "danger") return 2;
  return 0;
}

function groupItems(items: StaffOverflowMenuItem[]): StaffOverflowMenuItem[] {
  return [...items].sort((a, b) => sectionOrder(a.section) - sectionOrder(b.section));
}

export function StaffOverflowButton({
  open,
  ariaLabel,
  ariaControls,
  disabled,
  onClick,
}: {
  open: boolean;
  ariaLabel: string;
  ariaControls?: string;
  disabled?: boolean;
  onClick: (e: ReactMouseEvent) => void;
}) {
  return (
    <button
      type="button"
      className="staff-overflow-btn"
      aria-expanded={open}
      aria-haspopup="menu"
      aria-controls={ariaControls}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
    >
      ⋯
    </button>
  );
}

export default function StaffOverflowMenu({ items, ariaLabel = "더보기 메뉴" }: StaffOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; maxH?: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLUListElement>(null);
  const menuId = useId();
  const mobileSheet = useIsMobileSheet();

  const close = useCallback(() => setOpen(false), []);

  const sorted = groupItems(items);

  useLayoutEffect(() => {
    if (!open || mobileSheet || !btnRef.current) {
      setPos(null);
      return;
    }
    const rect = btnRef.current.getBoundingClientRect();
    const menuW = 192;
    const pad = 8;
    let left = rect.right - menuW;
    left = Math.max(pad, Math.min(left, window.innerWidth - menuW - pad));
    const gap = 4;
    const itemH = 40;
    const naturalH = sorted.length * itemH + 12;
    const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    let top: number;
    let maxH: number | undefined;
    if (spaceBelow >= naturalH || spaceBelow >= spaceAbove) {
      top = rect.bottom + gap;
      if (naturalH > spaceBelow) maxH = spaceBelow;
    } else {
      top = Math.max(pad, rect.top - gap - Math.min(naturalH, spaceAbove));
      if (naturalH > spaceAbove) maxH = spaceAbove;
    }
    setPos({ top, left, maxH });
  }, [open, mobileSheet, sorted.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onScroll = (e: Event) => {
      const t = e.target;
      if (panelRef.current && t instanceof Node && panelRef.current.contains(t)) {
        return;
      }
      close();
    };
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      close();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("mousedown", onDoc);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("mousedown", onDoc);
    };
  }, [open, close]);

  const toggle = (e: ReactMouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setOpen((v) => !v);
  };

  const renderItems = () => {
    let lastSection = -1;
    const nodes: ReactNode[] = [];
    sorted.forEach((item) => {
      const sec = sectionOrder(item.section);
      if (nodes.length > 0 && sec > lastSection) {
        nodes.push(<li key={`sep-${item.id}`} className="staff-overflow-sep" role="separator" />);
      }
      lastSection = sec;
      nodes.push(
        <li key={item.id} role="none">
          <button
            type="button"
            role="menuitem"
            className={`staff-overflow-item${item.danger ? " is-danger" : ""}`}
            disabled={item.disabled}
            onClick={(e) => {
              e.stopPropagation();
              close();
              item.onClick();
            }}
          >
            <span className="staff-overflow-item-label">{item.label}</span>
            {item.sub ? <span className="staff-overflow-item-sub">{item.sub}</span> : null}
          </button>
        </li>
      );
    });
    return nodes;
  };

  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          mobileSheet ? (
            <>
              <button
                type="button"
                className="staff-overflow-backdrop"
                aria-label="메뉴 닫기"
                onClick={close}
              />
              <div className="staff-overflow-sheet">
                <ul
                  id={menuId}
                  ref={panelRef}
                  className="staff-overflow-panel staff-overflow-panel-sheet"
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {renderItems()}
                </ul>
              </div>
            </>
          ) : (
            <ul
              id={menuId}
              ref={panelRef}
              className="staff-overflow-panel staff-overflow-panel-fixed"
              role="menu"
              style={
                pos
                  ? {
                      top: pos.top,
                      left: pos.left,
                      ...(pos.maxH != null ? { maxHeight: pos.maxH } : {}),
                    }
                  : { visibility: "hidden" }
              }
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {renderItems()}
            </ul>
          ),
          document.body
        )
      : null;

  return (
    <div className="staff-overflow-wrap">
      <button
        ref={btnRef}
        type="button"
        className="staff-overflow-btn"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={toggle}
        onPointerDown={(e) => e.stopPropagation()}
      >
        ⋯
      </button>
      {panel}
    </div>
  );
}