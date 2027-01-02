const TZ = "Asia/Seoul";

function kstYmdParts(d: Date): { y: number; m: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(d);
  return {
    y: Number(parts.find((p) => p.type === "year")?.value),
    m: Number(parts.find((p) => p.type === "month")?.value),
    day: Number(parts.find((p) => p.type === "day")?.value),
  };
}

function kstDow(d: Date): number {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" });
  const w = fmt.format(d);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[w] ?? 0;
}

const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
const DOW_KO_FULL = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"] as const;

/** 한국 시간 기준 이번 주 월요일~일요일 날짜 (표시용) */
export function formatKstWeekRangeLine(now = new Date()): string {
  const { y, m, day } = kstYmdParts(now);
  const dow = kstDow(now);
  const toMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(Date.UTC(y, m - 1, day + toMonday));
  const sunday = new Date(Date.UTC(y, m - 1, day + toMonday + 6));

  const fmtPart = (d: Date) => {
    const mm = d.getUTCMonth() + 1;
    const dd = d.getUTCDate();
    const dowIdx = d.getUTCDay();
    return `${mm}.${dd}(${DOW_KO[dowIdx]})`;
  };

  return `${fmtPart(monday)} – ${fmtPart(sunday)}`;
}

function kstDayNumber(y: number, m: number, day: number): number {
  return Math.floor(Date.UTC(y, m - 1, day) / 86_400_000);
}

/** 이번 주(월~일, KST)에 시각이 포함되는지 */
export function isInCurrentKstWeek(iso: string, now = new Date()): boolean {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return false;
  const watched = new Date(t);
  const w = kstYmdParts(watched);
  const n = kstYmdParts(now);
  const wDow = kstDow(watched);
  const wMondayOffset = wDow === 0 ? -6 : 1 - wDow;
  const wMon = kstDayNumber(w.y, w.m, w.day + wMondayOffset);

  const nDow = kstDow(now);
  const nMondayOffset = nDow === 0 ? -6 : 1 - nDow;
  const nMon = kstDayNumber(n.y, n.m, n.day + nMondayOffset);

  return wMon === nMon;
}

/** 최근 시청 목록 날짜: 오늘 · 어제 · 요일 · M.D */
export function formatRecentWatchDateLabel(iso: string, now = new Date()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const watched = new Date(t);
  const w = kstYmdParts(watched);
  const n = kstYmdParts(now);
  const wNum = kstDayNumber(w.y, w.m, w.day);
  const nNum = kstDayNumber(n.y, n.m, n.day);
  const diff = nNum - wNum;
  if (diff === 0) return "오늘";
  if (diff === 1) return "어제";
  if (diff >= 2 && diff < 7) return DOW_KO_FULL[kstDow(watched)] ?? "";
  return `${w.m}.${w.day}`;
}