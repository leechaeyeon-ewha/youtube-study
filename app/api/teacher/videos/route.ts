import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { fetchAllVideosTeacher } from "@/lib/supabasePaginatedFetch";
import { requireTeacher } from "@/lib/auth/requireRole";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** 강사: 영상 목록 조회 (배정용). 삭제 불가. */
export async function GET(req: Request) {
  const teacher = await requireTeacher(req);
  if (!teacher) {
    return NextResponse.json({ error: "강사만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  // fetchAllVideosTeacher → fetchAllPaginated(activeOnly: true) → deleted_at IS NULL (count·페이지 동일)
  const { data, error } = await fetchAllVideosTeacher(supabase);

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json(data ?? []);
}

/** 강사: 새 영상 등록만 가능. 삭제 API 없음. 숨김(deleted_at) 행은 복구 후 반환. */
export async function POST(req: Request) {
  const teacher = await requireTeacher(req);
  if (!teacher) {
    return NextResponse.json({ error: "강사만 접근할 수 있습니다." }, { status: 401 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }
  const body = await req.json().catch(() => ({}));
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const videoIdFromBody = typeof body.video_id === "string" ? body.video_id.trim() : "";
  let videoId = videoIdFromBody;
  if (!videoId && url) {
    const { extractYoutubeVideoId } = await import("@/lib/youtube");
    videoId = extractYoutubeVideoId(url) ?? "";
  }
  if (!videoId || videoId.length !== 11) {
    return NextResponse.json({ error: "유효한 YouTube 영상 ID 또는 URL을 입력해 주세요." }, { status: 400 });
  }
  const title = typeof body.title === "string" && body.title.trim()
    ? body.title.trim()
    : `영상 ${videoId}`;

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: existing, error: fetchError } = await supabase
    .from("videos")
    .select("id, deleted_at, course_id")
    .eq("video_id", videoId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (existing?.id) {
    if (existing.deleted_at != null) {
      const { data: restored, error: restoreError } = await supabase
        .from("videos")
        .update({ title, deleted_at: null })
        .eq("id", existing.id)
        .select("id, title, video_id")
        .single();
      if (restoreError || !restored) {
        return NextResponse.json(
          { error: restoreError?.message ?? "숨겨진 영상 복구에 실패했습니다." },
          { status: 500 }
        );
      }
      return NextResponse.json(restored);
    }

    if (existing.course_id != null) {
      return NextResponse.json(
        { error: "다른 재생목록에 등록된 영상입니다. 관리자에게 문의해 주세요." },
        { status: 400 }
      );
    }

    return NextResponse.json({ error: "이미 등록된 영상입니다." }, { status: 400 });
  }

  const { data: inserted, error } = await supabase
    .from("videos")
    .insert({ title, video_id: videoId })
    .select("id, title, video_id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "이미 등록된 영상입니다." }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(inserted);
}