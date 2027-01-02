/** 학생 홈 상단·로그인 스티커 — 한국 시간, 화면을 연 시각 기준 (예: 1월 2일 토요일) */
export function formatKstDateLine(now = new Date()): string {
  const raw = now.toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
  return raw.replace(/^\d{4}년\s*/, "").trim();
}