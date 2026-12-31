import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  formatSyncVideoDurationsMessage,
  syncVideoDurationsFromYoutube,
} from "@/lib/admin/syncVideoDurations";
import { requireAdmin } from "@/lib/auth/requireRole";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const youtubeApiKey = (process.env.YOUTUBE_API_KEY ?? "").trim();

/** 관리자: 방금 등록한 영상 등 지정 ID만 duration_sec 채우기 (등록 화면용) */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "관리자만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }
  if (!youtubeApiKey) {
    return NextResponse.json({ error: "YOUTUBE_API_KEY가 설정되지 않았습니다." }, { status: 500 });
  }

  let body: { videoIds?: string[] };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const videoIds = Array.isArray(body.videoIds)
    ? body.videoIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  if (videoIds.length === 0) {
    return NextResponse.json({ error: "videoIds가 필요합니다." }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  try {
    const result = await syncVideoDurationsFromYoutube(supabase, youtubeApiKey, {
      videoDbIds: videoIds,
    });
    if (result.saveFailed > 0) {
      return NextResponse.json(
        {
          ok: false,
          ...result,
          message: formatSyncVideoDurationsMessage(result),
          error: result.saveErrorSample ?? "일부 영상 길이를 DB에 저장하지 못했습니다.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      ...result,
      message: formatSyncVideoDurationsMessage(result),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}