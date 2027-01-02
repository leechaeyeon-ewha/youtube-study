"use client";

import { AuthProvider } from "@/lib/auth/AuthProvider";
import { getWrongZoneRedirectPath } from "@/lib/auth/wrongZoneRedirect";
import type { ProfileRole } from "@/lib/types";

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider
      allowedRoles={["parent"]}
      resolveWrongRoleRedirect={(role: ProfileRole | null) => getWrongZoneRedirectPath(role)}
    >
      {children}
    </AuthProvider>
  );
}