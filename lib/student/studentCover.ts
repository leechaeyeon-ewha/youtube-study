export type CoverColorClass = "c1" | "c2" | "c3" | "c4";

const COVER_COLORS: CoverColorClass[] = ["c1", "c2", "c3", "c4"];

export interface PlaylistCoverColorInput {
  id: string;
  earliestAssignedAt?: string;
}

/**
 * 배정이 오래된 재생목록부터 c1→c4를 돌려 붙입니다.
 * id·배정 시각 기준이라 새 재생목록이 생겨도 기존 id의 색은 바뀌지 않습니다.
 */
export function buildPlaylistCoverColorMap(
  playlists: PlaylistCoverColorInput[]
): ReadonlyMap<string, CoverColorClass> {
  const sorted = [...playlists].sort((a, b) => {
    const ea = a.earliestAssignedAt ?? "";
    const eb = b.earliestAssignedAt ?? "";
    if (ea !== eb) return ea.localeCompare(eb);
    return a.id.localeCompare(b.id);
  });
  const map = new Map<string, CoverColorClass>();
  sorted.forEach((pl, index) => {
    map.set(pl.id, COVER_COLORS[index % COVER_COLORS.length]!);
  });
  return map;
}

export function getPlaylistCoverColorClass(
  map: ReadonlyMap<string, CoverColorClass>,
  playlistId: string
): CoverColorClass {
  return map.get(playlistId) ?? "c1";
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

/** videos.duration_sec → 분 단위 표시용 */
export function formatVideoDurationMinutes(durationSec: number): string {
  const min = Math.max(1, Math.round(durationSec / 60));
  return `${min}분`;
}