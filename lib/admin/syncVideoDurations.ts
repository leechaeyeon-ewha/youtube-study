import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllVideosForTitleRefresh } from "@/lib/supabasePaginatedFetch";
import { fetchYoutubeContentDurations } from "@/lib/youtube/duration";
import { isDurationSecColumnError, updateVideoDurationSec } from "@/lib/youtube/videoDurationPersist";

export type SyncVideoDurationsResult = {
  total: number;
  saved: number;
  saveFailed: number;
  fetchFailed: number;
  stillEmpty: number;
  saveErrorSample: string | null;
};

type VideoRow = { id: string; video_id: string; title: string | null; duration_sec?: number | null };

async function countVideosWithEmptyDuration(supabase: SupabaseClient): Promise<number | null> {
  const { count, error } = await supabase
    .from("videos")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null)
    .is("duration_sec", null);
  if (error) {
    if (isDurationSecColumnError(error.message)) return null;
    return null;
  }
  return count ?? 0;
}

/** YouTube contentDetails로 duration_sec 일괄·부분 동기화 */
export async function syncVideoDurationsFromYoutube(
  supabase: SupabaseClient,
  youtubeApiKey: string,
  opts?: { videoDbIds?: string[] }
): Promise<SyncVideoDurationsResult> {
  const filterIds = opts?.videoDbIds?.length ? new Set(opts.videoDbIds) : null;

  const { data: videos, error: fetchErr } = await fetchAllVideosForTitleRefresh(supabase);
  if (fetchErr) {
    throw new Error(fetchErr);
  }

  let list = (videos ?? []) as VideoRow[];
  if (filterIds) {
    list = list.filter((v) => filterIds.has(v.id));
  }

  if (list.length === 0) {
    const stillEmpty = (await countVideosWithEmptyDuration(supabase)) ?? 0;
    return {
      total: 0,
      saved: 0,
      saveFailed: 0,
      fetchFailed: 0,
      stillEmpty,
      saveErrorSample: null,
    };
  }

  const youtubeIds = list.map((v) => v.video_id).filter(Boolean);
  const { items, error: ytErr } = await fetchYoutubeContentDurations(youtubeIds, youtubeApiKey);
  if (ytErr) {
    throw new Error(ytErr);
  }

  const durationByYoutube = new Map(items.map((i) => [i.youtubeVideoId, i.durationSec]));

  let saved = 0;
  let saveFailed = 0;
  let fetchFailed = 0;
  let saveErrorSample: string | null = null;
  let columnMissing = false;

  for (const v of list) {
    const sec = durationByYoutube.get(v.video_id);
    if (sec == null) {
      fetchFailed += 1;
      continue;
    }
    const outcome = await updateVideoDurationSec(supabase, v.id, sec);
    if (outcome.status === "ok") {
      saved += 1;
    } else if (outcome.status === "column_missing") {
      columnMissing = true;
      saveFailed += 1;
      if (!saveErrorSample) {
        saveErrorSample =
          "videos.duration_sec 칸이 DB에 없습니다. migration_videos_duration_sec.sql을 실행해 주세요.";
      }
    } else {
      saveFailed += 1;
      if (!saveErrorSample) saveErrorSample = outcome.message;
    }
  }

  let stillEmpty = 0;
  if (columnMissing) {
    stillEmpty = list.length;
  } else {
    const counted = await countVideosWithEmptyDuration(supabase);
    stillEmpty = counted ?? list.filter((v) => v.duration_sec == null).length;
  }

  return {
    total: list.length,
    saved,
    saveFailed,
    fetchFailed,
    stillEmpty,
    saveErrorSample,
  };
}

export function formatSyncVideoDurationsMessage(r: SyncVideoDurationsResult): string {
  return [
    `대상 ${r.total}개`,
    `저장 ${r.saved}개`,
    `DB 저장 실패 ${r.saveFailed}개`,
    `유튜브에서 길이 못 가져옴 ${r.fetchFailed}개`,
    `아직 길이 비어 있음(전체 활성 영상) ${r.stillEmpty}개`,
  ].join(" · ");
}