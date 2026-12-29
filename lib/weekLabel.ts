/** 한국 시간(Asia/Seoul), 월요일 시작 주차 — 예: "12월 5주차" */
export function getWeekLabelKst(now = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")?.value);
  const m = Number(parts.find((p) => p.type === "month")?.value) - 1;
  const d = Number(parts.find((p) => p.type === "day")?.value);
  const kst = new Date(y, m, d);
  const dow = kst.getDay();
  const toMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(y, m, d + toMonday);
  const month = monday.getMonth() + 1;
  const weekInMonth = Math.floor((monday.getDate() - 1) / 7) + 1;
  return `${month}월 ${weekInMonth}주차`;
}