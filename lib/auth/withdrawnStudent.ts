import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTH_ME_SESSION_CACHE_KEY } from "@/lib/auth/authMeCacheKey";
import { clearProfileResolveInflight } from "@/lib/auth/resolveZoneProfile";
import { clearStudentAssignmentsCache } from "@/lib/studentAssignmentsCache";

export type EnrollmentStatus = "enrolled" | "withdrawn";

export function isWithdrawnStudentProfile(profile: {
  role?: string | null;
  enrollment_status?: string | null;
}): boolean {
  return profile.role === "student" && (profile.enrollment_status ?? "enrolled") === "withdrawn";
}

/** 퇴원생 세션 종료: 로그인 시드·과제 캐시 제거 후 로그인 화면(퇴원 안내) */
export async function logoutWithdrawnStudentClient(
  supabase: SupabaseClient | null
): Promise<void> {
  try {
    if (supabase) {
      await supabase.auth.signOut({ scope: "local" });
    }
  } catch {
    // 네트워크 오류여도 로컬 정리는 진행
  }
  clearProfileResolveInflight();
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(AUTH_ME_SESSION_CACHE_KEY);
    } catch {
      // ignore
    }
  }
  clearStudentAssignmentsCache();
  if (typeof window !== "undefined") {
    window.location.replace("/login?error=withdrawn");
  }
}