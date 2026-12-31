import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchYoutubeContentDurations } from "@/lib/youtube/duration";

export function isDurationSecColumnError(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes("duration_sec") || m.includes("does not exist") || m.includes("column");
}

/** 등록·복구 시 insert. duration_sec 칸이 없으면 해당 필드만 빼고 재시도 */
export async function insertVideoRowResilient(
  supabase: SupabaseClient,
  baseRow: Record<string, unknown>,
  durationSec?: number | null
): Promise<{ id: string | null; error: string | null }> {
  const row: Record<string, unknown> = { ...baseRow };
  if (durationSec != null && Number.isFinite(durationSec) && durationSec > 0) {
    row.duration_sec = Math.round(durationSec);
  }

  let result = await supabase.from("videos").insert(row).select("id").single();
  if (result.error && row.duration_sec != null && isDurationSecColumnError(result.error.message)) {
    const without = { ...row };
    delete without.duration_sec;
    result = await supabase.from("videos").insert(without).select("id").single();
  }

  if (result.error) return { id: null, error: result.error.message };
  return { id: (result.data as { id: string } | null)?.id ?? null, error: null };
}

export async function resolveDurationSecFromYoutube(
  youtubeVideoId: string,
  youtubeApiKey?: string | null
): Promise<number | null> {
  const key = (youtubeApiKey ?? "").trim();
  if (!key || !youtubeVideoId) return null;
  const { items, error } = await fetchYoutubeContentDurations([youtubeVideoId], key);
  if (error || !items.length) return null;
  return items[0]?.durationSec ?? null;
}

export async function updateVideoDurationSec(
  supabase: SupabaseClient,
  videoDbId: string,
  durationSec: number
): Promise<{ status: "ok" } | { status: "column_missing" } | { status: "db_error"; message: string }> {
  const sec = Math.round(durationSec);
  const { error } = await supabase.from("videos").update({ duration_sec: sec }).eq("id", videoDbId);
  if (!error) return { status: "ok" };
  if (isDurationSecColumnError(error.message)) return { status: "column_missing" };
  return { status: "db_error", message: error.message };
}

/** 등록 직후 best-effort. 실패해도 throw 하지 않음 */
export async function tryBackfillVideoDurationSec(
  supabase: SupabaseClient,
  params: { videoDbId: string; youtubeVideoId: string; youtubeApiKey?: string | null }
): Promise<void> {
  const sec = await resolveDurationSecFromYoutube(params.youtubeVideoId, params.youtubeApiKey);
  if (sec == null) return;
  const outcome = await updateVideoDurationSec(supabase, params.videoDbId, sec);
  if (outcome.status === "db_error") {
    console.warn("[videoDurationPersist] backfill failed:", outcome.message);
  }
}