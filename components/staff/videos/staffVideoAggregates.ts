export type PreventSkipAggregate = "on" | "off" | "mixed";

export function getCoursePreventSkipAggregate(
  videos: { prevent_skip_default?: boolean | null }[]
): PreventSkipAggregate {
  if (videos.length === 0) return "off";
  const allOn = videos.every((v) => (v.prevent_skip_default ?? true) === true);
  const allOff = videos.every((v) => v.prevent_skip_default === false);
  if (allOn) return "on";
  if (allOff) return "off";
  return "mixed";
}

/** 재생목록 카드용 읽기 전용 설정 칩 */
export function getPlaylistSettingChipLabels(
  videos: {
    is_visible?: boolean | null;
    is_weekly_assignment?: boolean | null;
    prevent_skip_default?: boolean | null;
  }[]
): string[] {
  const chips: string[] = [];
  if (videos.length === 0) return chips;

  const weeklyAll = videos.every((v) => v.is_weekly_assignment === true);
  const weeklyAny = videos.some((v) => v.is_weekly_assignment === true);
  if (weeklyAll) chips.push("주간 과제");
  else if (weeklyAny) chips.push("주간 과제 일부");

  const skip = getCoursePreventSkipAggregate(videos);
  if (skip === "on") chips.push("스킵 방지");
  else if (skip === "mixed") chips.push("스킵 방지 일부");
  else chips.push("스킵 허용");

  const hiddenAll = videos.every((v) => v.is_visible === false);
  const hiddenAny = videos.some((v) => v.is_visible === false);
  if (hiddenAll) chips.push("숨김");
  else if (hiddenAny) chips.push("숨김 일부");

  return chips;
}

export function courseTagFromTitle(title: string, maxLen = 6): string {
  const t = title.trim();
  if (!t) return "목록";
  if (t.length <= maxLen) return t;
  return `${t.slice(0, Math.max(1, maxLen - 1))}…`;
}