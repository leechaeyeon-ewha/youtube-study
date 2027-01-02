"use client";

import { useId } from "react";
import Modal from "@/components/Modal";
import type { StudentManageRow, StudentMenuAction } from "@/components/staff/StudentManageList";

export type StudentMenuItem = {
  action: StudentMenuAction;
  label: string;
  sub?: string;
  danger?: boolean;
};

type Props = {
  open: boolean;
  student: StudentManageRow | null;
  items: StudentMenuItem[];
  actionLoading: boolean;
  onClose: () => void;
  onAction: (action: StudentMenuAction, student: StudentManageRow) => void;
};

function displayName(s: StudentManageRow): string {
  return s.full_name || s.email || s.id.slice(0, 8);
}

export default function StudentActionsMenuModal({
  open,
  student,
  items,
  actionLoading,
  onClose,
  onAction,
}: Props) {
  const titleId = useId();

  if (!student) return null;

  const name = displayName(student);

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!actionLoading}
      dismissDisabled={actionLoading}
      mobileSheet
      labelledBy={titleId}
    >
      <div className="stu-assign-modal stu-actions-menu-modal">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 id={titleId} className="stu-modal-h mb-0 break-words">
            {name}
          </h3>
          <button type="button" className="btn ghost sm shrink-0" onClick={onClose} disabled={actionLoading}>
            닫기
          </button>
        </div>
        <div className="stu-menu-actions" role="menu">
          {items.map((item) => (
            <button
              key={item.action}
              type="button"
              role="menuitem"
              disabled={actionLoading}
              className={`stu-menu-action btn btn-full${item.danger ? " danger-ghost" : " ghost"}`}
              onClick={() => {
                onClose();
                onAction(item.action, student);
              }}
            >
              <span className="stu-menu-action-label">{item.label}</span>
              {item.sub ? <span className="stu-menu-action-sub">{item.sub}</span> : null}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}