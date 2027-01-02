import { compareByName } from "@/lib/listSort";

/**
 * 제목에서 강 번호를 추출합니다. 여러 숫자가 있으면 `N강` 패턴을 우선하고,
 * 없으면 1~999 범위의 가장 작은 숫자를 씁니다.
 */
export function extractLectureNumberFromTitle(title: string): number | null {
  const t = title.trim();
  if (!t) return null;

  const gangMatch = t.match(/(?:^|[^\d])(\d{1,4})\s*강(?:\b|[^\d]|$)/);
  if (gangMatch) {
    const n = Number(gangMatch[1]);
    if (Number.isFinite(n)) return n;
  }

  const nums = [...t.matchAll(/\d+/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 999);

  if (nums.length === 0) return null;
  if (nums.length === 1) return nums[0]!;
  return Math.min(...nums);
}

export function compareStudentLectureTitles(a: string, b: string, asc: boolean): number {
  const na = extractLectureNumberFromTitle(a);
  const nb = extractLectureNumberFromTitle(b);

  if (na != null && nb != null && na !== nb) {
    const cmp = na - nb;
    return asc ? cmp : -cmp;
  }
  if (na != null && nb == null) return asc ? -1 : 1;
  if (na == null && nb != null) return asc ? 1 : -1;
  return compareByName(a, b, asc);
}