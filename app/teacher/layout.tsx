"use client";

import { AuthProvider } from "@/lib/auth/AuthProvider";
import { getWrongZoneRedirectPath } from "@/lib/auth/wrongZoneRedirect";
import type { ProfileRole } from "@/lib/types";
import StaffShell, { type StaffNavItem } from "@/components/staff/StaffShell";

const TEACHER_NAV: StaffNavItem[] = [
  { href: "/teacher", label: "대시보드", tabLabel: "홈" },
  { href: "/teacher/videos", label: "영상 관리", tabLabel: "영상" },
  { href: "/teacher/classes", label: "반 관리", tabLabel: "반" },
  { href: "/teacher/assign", label: "배정 목록", tabLabel: "배정" },
  { href: "/teacher/settings", label: "계정 설정", tabLabel: "설정" },
];

function teacherWrongRoleRedirect(role: ProfileRole | null): string {
  return getWrongZoneRedirectPath(role);
}

function TeacherLayoutContent({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell roleLabel="강사" roleSubtitle="강사" nav={TEACHER_NAV}>
      {children}
    </StaffShell>
  );
}

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider allowedRoles={["teacher"]} resolveWrongRoleRedirect={teacherWrongRoleRedirect}>
      <TeacherLayoutContent>{children}</TeacherLayoutContent>
    </AuthProvider>
  );
}