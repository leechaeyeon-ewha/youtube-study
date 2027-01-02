"use client";

import InAppBrowserGuard from "@/components/InAppBrowserGuard";
import StudentYoutubePrefetch from "@/components/student/StudentYoutubePrefetch";
import StudentTabBar from "@/components/student/StudentTabBar";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { getWrongZoneRedirectPath } from "@/lib/auth/wrongZoneRedirect";
import type { ProfileRole } from "@/lib/types";

export default function StudentLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider
      allowedRoles={["student", "teacher"]}
      prefetchStudentAssignments
      resolveWrongRoleRedirect={(role: ProfileRole | null) => getWrongZoneRedirectPath(role)}
    >
      <StudentYoutubePrefetch />
      <div className="student-app-shell">
        <div className="student-app-frame">
          <InAppBrowserGuard className="pt-1" />
          <div className="student-app-inner">{children}</div>
          <StudentTabBar />
        </div>
      </div>
    </AuthProvider>
  );
}