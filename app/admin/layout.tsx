"use client";

import { AuthProvider } from "@/lib/auth/AuthProvider";
import { getWrongZoneRedirectPath } from "@/lib/auth/wrongZoneRedirect";
import type { ProfileRole } from "@/lib/types";
import StaffShell, { type StaffNavItem } from "@/components/staff/StaffShell";

const ADMIN_NAV: StaffNavItem[] = [
  { href: "/admin", label: "대시보드", tabLabel: "홈" },
  { href: "/admin/videos", label: "영상 관리", tabLabel: "영상" },
  { href: "/admin/classes", label: "반 관리", tabLabel: "반" },
  { href: "/admin/assign", label: "배정 목록", tabLabel: "배정" },
];

function adminWrongRoleRedirect(role: ProfileRole | null): string {
  return getWrongZoneRedirectPath(role);
}

function AdminLayoutContent({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell roleLabel="관리자" roleSubtitle="관리자" nav={ADMIN_NAV}>
      {children}
    </StaffShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider allowedRoles={["admin"]} resolveWrongRoleRedirect={adminWrongRoleRedirect}>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </AuthProvider>
  );
}