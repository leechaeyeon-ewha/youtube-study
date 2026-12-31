/** 관리자 브라우저에서 등록 직후 duration_sec 채우기 (best-effort) */
export async function requestAdminBackfillVideoDurations(
  accessToken: string | null | undefined,
  videoDbIds: string[]
): Promise<void> {
  if (!accessToken || videoDbIds.length === 0) return;
  try {
    await fetch("/api/admin/backfill-video-durations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ videoIds: videoDbIds }),
    });
  } catch {
    // 등록은 이미 성공 — 길이 채우기만 생략
  }
}