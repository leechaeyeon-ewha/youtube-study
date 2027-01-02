import type { ProfileRole } from "@/lib/types";

export type RoleHomePath = "/admin" | "/teacher" | "/student" | "/parent" | "/login";

/** 역할별 첫 화면. 알 수 없는 역할은 /login (호출 측에서 세션 정리). */
export function getHomePathForRole(role: string | null | undefined): RoleHomePath {
  switch (role) {
    case "admin":
      return "/admin";
    case "teacher":
      return "/teacher";
    case "student":
      return "/student";
    case "parent":
      return "/parent";
    default:
      return "/login";
  }
}

export function isKnownProfileRole(role: string | null | undefined): role is ProfileRole {
  return role === "admin" || role === "teacher" || role === "student" || role === "parent";
}