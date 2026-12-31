const YOUTUBE_VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos";

/** ISO 8601 duration (PT1H2M3S) → 초 */
export function parseIso8601Duration(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== "string") return null;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const s = Number(m[3] ?? 0);
  const total = h * 3600 + min * 60 + s;
  return total > 0 ? total : null;
}

export type YoutubeDurationItem = { youtubeVideoId: string; durationSec: number };

/** 최대 50개씩 YouTube Data API contentDetails 조회 */
export async function fetchYoutubeContentDurations(
  youtubeVideoIds: string[],
  apiKey: string
): Promise<{ items: YoutubeDurationItem[]; error: string | null }> {
  const out: YoutubeDurationItem[] = [];
  const BATCH = 50;

  for (let i = 0; i < youtubeVideoIds.length; i += BATCH) {
    const batch = youtubeVideoIds.slice(i, i + BATCH);
    const url = `${YOUTUBE_VIDEOS_URL}?part=contentDetails&id=${batch
      .map((id) => encodeURIComponent(id))
      .join(",")}&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    const data = (await res.json()) as {
      error?: { message?: string };
      items?: { id?: string; contentDetails?: { duration?: string } }[];
    };

    if (data.error?.message) {
      return { items: out, error: data.error.message };
    }

    for (const item of data.items ?? []) {
      const id = item.id;
      if (!id) continue;
      const sec = parseIso8601Duration(item.contentDetails?.duration);
      if (sec != null) out.push({ youtubeVideoId: id, durationSec: sec });
    }
  }

  return { items: out, error: null };
}