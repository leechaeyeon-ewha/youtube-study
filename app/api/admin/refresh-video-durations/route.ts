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

/** 관리자: 등록된 모든 영상의 duration_sec를 YouTube contentDetails로 일괄 채움 */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "관리자만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }
  if (!youtubeApiKey) {
    return NextResponse.json(
      { error: "YOUTUBE_API_KEY가 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const result = await syncVideoDurationsFromYoutube(supabase, youtubeApiKey);
    const message = formatSyncVideoDurationsMessage(result);

    if (result.total === 0) {
      return NextResponse.json({
        ok: true,
        ...result,
        message: result.stillEmpty === 0 ? "등록된 영상이 없습니다." : message,
      });
    }

    if (result.saveFailed > 0) {
      return NextResponse.json(
        {
          ok: false,
          ...result,
          message,
          error: result.saveErrorSample ?? "일부 영상 길이를 DB에 저장하지 못했습니다.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      ...result,
      message,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}