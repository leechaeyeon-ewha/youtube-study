import type { Profile, ProfileRole } from "@/lib/types";

import { AUTH_ME_SESSION_CACHE_KEY } from "@/lib/auth/authMeCacheKey";

const LOGIN_PROFILE_SEED_KEY = AUTH_ME_SESSION_CACHE_KEY;

const profileResolveByUserId = new Map<string, Promise<Profile | null>>();

export function readLoginProfileSeedForUser(userId: string): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(LOGIN_PROFILE_SEED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Profile & { at?: number };
    if (!parsed.id || parsed.id !== userId || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 진행 중인 프로필 확인 Promise 전부 제거 (로그아웃 시) */
export function clearProfileResolveInflight(): void {
  profileResolveByUserId.clear();
}

/**
 * userId당 동시에 하나의 프로필 확인만 실행 (/api/auth/me 최대 1회).
 * init·SIGNED_IN·INITIAL_SESSION 순서와 무관하게 공유.
 */
export function resolveZoneProfile(
  userId: string,
  token: string,
  options: {
    allowedRoles: ProfileRole[];
    fetchProfile: (token: string) => Promise<Profile | null>;
  }
): Promise<Profile | null> {
  const inflight = profileResolveByUserId.get(userId);
  if (inflight) return inflight;

  const promise = (async (): Promise<Profile | null> => {
    const seed = readLoginProfileSeedForUser(userId);
    let nextProfile: Profile | null = seed;
    if (!nextProfile || !options.allowedRoles.includes(nextProfile.role)) {
      nextProfile = await options.fetchProfile(token);
    }
    return nextProfile;
  })().finally(() => {
    profileResolveByUserId.delete(userId);
  });

  profileResolveByUserId.set(userId, promise);
  return promise;
}