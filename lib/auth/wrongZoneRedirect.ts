import { getHomePathForRole } from "@/lib/auth/roleHome";
import type { ProfileRole } from "@/lib/types";

/** 역할 구역이 맞지 않을 때 보낼 경로 (알 수 없는 역할은 로그인). */
export function getWrongZoneRedirectPath(role: ProfileRole | null): string {
  if (!role) return "/login";
  return getHomePathForRole(role);
}