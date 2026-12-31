export type CoverColorClass = "c1" | "c2" | "c3" | "c4";

const COVER_COLORS: CoverColorClass[] = ["c1", "c2", "c3", "c4"];

/** 재생목록 id마다 항상 같은 표지 색 (c1~c4) */
export function playlistCoverColorClass(playlistId: string): CoverColorClass {
  let h = 0;
  for (let i = 0; i < playlistId.length; i++) {
    h = (h * 31 + playlistId.charCodeAt(i)) >>> 0;
  }
  return COVER_COLORS[h % COVER_COLORS.length]!;
}

export function coverShortTitle(title: string, maxLen = 16): string {
  const t = title.trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, Math.max(1, maxLen - 1))}…`;
}

/** 재생 시각 mm:ss (60분 이상이면 h:mm:ss) */
export function formatPlaybackClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
  return `${m}:${pad(sec)}`;
}

export function courseSubjectLabel(
  courses: { title: string; subject?: string | null } | null | undefined
): string | null {
  if (!courses || Array.isArray(courses)) return null;
  const raw = courses.subject;
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}