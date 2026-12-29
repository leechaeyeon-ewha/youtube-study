"use client";

import InAppBrowserGuard from "@/components/InAppBrowserGuard";
import StudentTabBar from "@/components/student/StudentTabBar";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import type { ProfileRole } from "@/lib/types";

export default function StudentLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <InAppBrowserGuard className="student-app-inner pt-2" />
      <AuthProvider
        allowedRoles={["student", "teacher"]}
        resolveWrongRoleRedirect={(role: ProfileRole | null) => {
          if (role === "admin") return "/admin";
          return "/login";
        }}
      >
        <div className="student-app-shell bg-slate-50 dark:bg-zinc-950">
          <div className="student-app-inner">{children}</div>
          <StudentTabBar />
        </div>
      </AuthProvider>
    </>
  );
}
