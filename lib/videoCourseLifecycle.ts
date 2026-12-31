import type { SupabaseClient } from "@supabase/supabase-js";
import {
  insertVideoRowResilient,
  resolveDurationSecFromYoutube,
  tryBackfillVideoDurationSec,
} from "@/lib/youtube/videoDurationPersist";

export function deletedAtNow(): string {
  return new Date().toISOString();
}

export type SoftHideVideosResult =
  | { ok: true; ids: string[] }
  | { ok: false; message: string };

/** 활성(deleted_at null) 영상만 숨김. 반드시 .select("id")로 건수 검증 */
export async function softHideVideos(
  supabase: SupabaseClient,
  opts: { videoId?: string; videoIds?: string[]; courseId?: string },
  at: string
): Promise<SoftHideVideosResult> {
  let query = supabase.from("videos").update({ deleted_at: at }).is("deleted_at", null).select("id");

  if (opts.videoId) {
    query = query.eq("id", opts.videoId);
  } else if (opts.videoIds && opts.videoIds.length > 0) {
    query = query.in("id", opts.videoIds);
  } else if (opts.courseId) {
    query = query.eq("course_id", opts.courseId);
  } else {
    return { ok: false, message: "숨길 영상 대상이 없습니다." };
  }

  const { data, error } = await query;
  if (error) return { ok: false, message: error.message };

  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  if (ids.length === 0) return { ok: false, message: "숨길 영상이 없습니다." };

  if (opts.videoId && ids.length !== 1) {
    return { ok: false, message: "영상 숨김에 실패했습니다." };
  }
  if (opts.videoIds && ids.length !== opts.videoIds.length) {
    return {
      ok: false,
      message: `선택한 ${opts.videoIds.length}개 중 ${ids.length}개만 숨겨졌습니다.`,
    };
  }

  return { ok: true, ids };
}

export type SoftHideCourseResult = { ok: true } | { ok: false; message: string };

export async function softHideCourse(
  supabase: SupabaseClient,
  courseId: string,
  at: string
): Promise<SoftHideCourseResult> {
  const { data, error } = await supabase
    .from("courses")
    .update({ deleted_at: at })
    .eq("id", courseId)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, message: error.message };
  if (!data?.length) return { ok: false, message: "숨길 재생목록이 없습니다." };
  return { ok: true };
}

/** 영상 숨김 후 호출. count 오류 시 아무 작업 안 함 */
export async function syncCourseHiddenIfNoActiveVideos(
  supabase: SupabaseClient,
  courseId: string | null | undefined,
  at: string
): Promise<void> {
  if (!courseId) return;

  const { count, error } = await supabase
    .from("videos")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId)
    .is("deleted_at", null);

  if (error) return;
  if ((count ?? 0) > 0) return;

  await softHideCourse(supabase, courseId, at);
}

export async function restoreCourseIfHidden(
  supabase: SupabaseClient,
  courseId: string
): Promise<void> {
  await supabase
    .from("courses")
    .update({ deleted_at: null })
    .eq("id", courseId)
    .not("deleted_at", "is", null)
    .select("id");
}

export type AttachYoutubeVideoResult =
  | { status: "inserted"; id: string }
  | { status: "restored"; id: string }
  | { status: "updated"; id: string }
  | { status: "skipped_same_course" }
  | { status: "rejected"; message: string };

export type StandaloneYoutubeVideoResult =
  | { status: "inserted"; id: string }
  | { status: "restored"; id: string }
  | { status: "existing"; id: string }
  | { status: "rejected"; message: string };

/** 단일(등록된 영상) 등록: 숨김 행은 course_id null로 복구. 활성 단일은 중복 거부(allowExistingActive 시 기존 id 반환). */
export async function registerOrRestoreStandaloneYoutubeVideo(
  supabase: SupabaseClient,
  params: { youtubeVideoId: string; title: string },
  opts?: { allowExistingActive?: boolean; youtubeApiKey?: string | null }
): Promise<StandaloneYoutubeVideoResult> {
  const { youtubeVideoId, title } = params;
  const youtubeApiKey = opts?.youtubeApiKey ?? null;

  const { data: existing, error: fetchError } = await supabase
    .from("videos")
    .select("id, course_id, deleted_at")
    .eq("video_id", youtubeVideoId)
    .maybeSingle();

  if (fetchError) {
    return { status: "rejected", message: fetchError.message };
  }

  if (existing?.id) {
    if (existing.deleted_at != null) {
      const { data: restored, error: restoreError } = await supabase
        .from("videos")
        .update({ title, course_id: null, deleted_at: null })
        .eq("id", existing.id)
        .select("id")
        .single();
      if (restoreError || !restored?.id) {
        return { status: "rejected", message: restoreError?.message ?? "영상 복구에 실패했습니다." };
      }
      await tryBackfillVideoDurationSec(supabase, {
        videoDbId: restored.id,
        youtubeVideoId,
        youtubeApiKey,
      });
      return { status: "restored", id: restored.id };
    }

    if (opts?.allowExistingActive) {
      return { status: "existing", id: existing.id };
    }

    if (existing.course_id != null) {
      return {
        status: "rejected",
        message: "다른 재생목록에 등록된 영상입니다. 먼저 해당 재생목록에서 제거해야 합니다.",
      };
    }

    return { status: "rejected", message: "이미 등록된 영상입니다." };
  }

  const durationSec = await resolveDurationSecFromYoutube(youtubeVideoId, youtubeApiKey);
  const { id: insertedId, error: insertError } = await insertVideoRowResilient(
    supabase,
    { title, video_id: youtubeVideoId },
    durationSec
  );

  if (insertError || !insertedId) {
    if (
      insertError?.includes("duplicate") ||
      insertError?.includes("23505") ||
      insertError?.includes("unique")
    ) {
      return { status: "rejected", message: "이미 등록된 영상입니다." };
    }
    return { status: "rejected", message: insertError ?? "영상 등록에 실패했습니다." };
  }

  if (durationSec == null && youtubeApiKey) {
    await tryBackfillVideoDurationSec(supabase, {
      videoDbId: insertedId,
      youtubeVideoId,
      youtubeApiKey,
    });
  }

  return { status: "inserted", id: insertedId };
}

/** deleted_at 있는 영상만 복구. 활성 영상은 기존 재생목록 규칙 유지 */
export async function attachYoutubeVideoToCourse(
  supabase: SupabaseClient,
  params: {
    youtubeVideoId: string;
    title: string;
    courseId: string;
    sortOrder?: number;
    youtubeApiKey?: string | null;
  }
): Promise<AttachYoutubeVideoResult> {
  const { youtubeVideoId, title, courseId, sortOrder, youtubeApiKey = null } = params;

  const { data: existing, error: fetchError } = await supabase
    .from("videos")
    .select("id, course_id, deleted_at")
    .eq("video_id", youtubeVideoId)
    .maybeSingle();

  if (fetchError) {
    return { status: "rejected", message: fetchError.message };
  }

  const patch: Record<string, unknown> = { title, course_id: courseId };
  if (sortOrder !== undefined) patch.sort_order = sortOrder;

  if (existing) {
    if (existing.deleted_at != null) {
      const { data: restored, error: restoreError } = await supabase
        .from("videos")
        .update({ ...patch, deleted_at: null })
        .eq("id", existing.id)
        .select("id")
        .single();
      if (restoreError || !restored?.id) {
        return { status: "rejected", message: restoreError?.message ?? "영상 복구에 실패했습니다." };
      }
      await restoreCourseIfHidden(supabase, courseId);
      await tryBackfillVideoDurationSec(supabase, {
        videoDbId: restored.id,
        youtubeVideoId,
        youtubeApiKey,
      });
      return { status: "restored", id: restored.id };
    }

    if (existing.course_id === courseId) {
      return { status: "skipped_same_course" };
    }
    if (existing.course_id != null) {
      return {
        status: "rejected",
        message: "다른 재생목록에 등록된 영상입니다. 먼저 해당 재생목록에서 제거해야 합니다.",
      };
    }

    const { data: updated, error: updateError } = await supabase
      .from("videos")
      .update(patch)
      .eq("id", existing.id)
      .select("id")
      .single();
    if (updateError || !updated?.id) {
      return { status: "rejected", message: updateError?.message ?? "영상 연결에 실패했습니다." };
    }
    await tryBackfillVideoDurationSec(supabase, {
      videoDbId: updated.id,
      youtubeVideoId,
      youtubeApiKey,
    });
    return { status: "updated", id: updated.id };
  }

  const durationSec = await resolveDurationSecFromYoutube(youtubeVideoId, youtubeApiKey);
  const insertRow: Record<string, unknown> = {
    title,
    video_id: youtubeVideoId,
    course_id: courseId,
  };
  if (sortOrder !== undefined) insertRow.sort_order = sortOrder;

  const { id: insertedId, error: insertError } = await insertVideoRowResilient(
    supabase,
    insertRow,
    durationSec
  );

  if (insertError || !insertedId) {
    return { status: "rejected", message: insertError ?? "영상 등록에 실패했습니다." };
  }
  if (durationSec == null && youtubeApiKey) {
    await tryBackfillVideoDurationSec(supabase, {
      videoDbId: insertedId,
      youtubeVideoId,
      youtubeApiKey,
    });
  }
  return { status: "inserted", id: insertedId };
}

/**
 * 재생목록 숨김: 활성 영상이 있으면 먼저 영상 숨김 성공 후 재생목록 숨김.
 * 활성 영상 0개(빈 재생목록)는 재생목록만 숨김.
 */
export async function hidePlaylistWithVideos(
  supabase: SupabaseClient,
  courseId: string,
  at: string
): Promise<{ ok: true; videoIds: string[] } | { ok: false; message: string }> {
  const { data: activeRows, error: listError } = await supabase
    .from("videos")
    .select("id")
    .eq("course_id", courseId)
    .is("deleted_at", null);

  if (listError) return { ok: false, message: listError.message };

  const activeIds = ((activeRows ?? []) as { id: string }[]).map((r) => r.id);

  if (activeIds.length > 0) {
    const hidden = await softHideVideos(supabase, { videoIds: activeIds }, at);
    if (!hidden.ok) return { ok: false, message: hidden.message };
  }

  const courseHidden = await softHideCourse(supabase, courseId, at);
  if (!courseHidden.ok) return { ok: false, message: courseHidden.message };

  return { ok: true, videoIds: activeIds };
}

export async function resolveOrCreateCourseForPlaylist(
  supabase: SupabaseClient,
  playlistId: string,
  courseTitle: string
): Promise<{ courseId: string } | { error: string }> {
  const { data: existing, error: findError } = await supabase
    .from("courses")
    .select("id, deleted_at")
    .eq("playlist_id", playlistId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (findError) return { error: findError.message };

  if (existing?.id) {
    if (existing.deleted_at != null) {
      const { data: restored, error: restoreError } = await supabase
        .from("courses")
        .update({ title: courseTitle, deleted_at: null })
        .eq("id", existing.id)
        .select("id")
        .single();
      if (restoreError || !restored?.id) {
        return { error: restoreError?.message ?? "재생목록 복구에 실패했습니다." };
      }
      return { courseId: restored.id };
    }

    const { data: updated, error: updateError } = await supabase
      .from("courses")
      .update({ title: courseTitle })
      .eq("id", existing.id)
      .select("id")
      .single();
    if (updateError || !updated?.id) {
      return { error: updateError?.message ?? "재생목록 갱신에 실패했습니다." };
    }
    return { courseId: updated.id };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("courses")
    .insert({ title: courseTitle, playlist_id: playlistId })
    .select("id")
    .single();

  if (insertError || !inserted?.id) {
    return { error: insertError?.message ?? "재생목록 생성에 실패했습니다." };
  }
  return { courseId: inserted.id };
}