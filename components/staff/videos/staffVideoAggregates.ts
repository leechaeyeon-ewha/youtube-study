export type PreventSkipAggregate = "on" | "off" | "mixed";

export type SettingChip = {
  label: string;
  variant: "weekly" | "skip" | "hidden";
};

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

/** 재생목록 카드용 읽기 전용 설정 칩 (켜진 것만; 없으면 호출 측에서 「설정 없음」) */
export function getPlaylistSettingChips(
  videos: {
    is_visible?: boolean | null;
    is_weekly_assignment?: boolean | null;
    prevent_skip_default?: boolean | null;
  }[]
): SettingChip[] {
  const chips: SettingChip[] = [];
  if (videos.length === 0) return chips;

  const weeklyAll = videos.every((v) => v.is_weekly_assignment === true);
  const weeklyAny = videos.some((v) => v.is_weekly_assignment === true);
  if (weeklyAll) chips.push({ label: "주간 과제", variant: "weekly" });
  else if (weeklyAny) chips.push({ label: "주간 과제 일부", variant: "weekly" });

  const skip = getCoursePreventSkipAggregate(videos);
  if (skip === "on") chips.push({ label: "스킵 방지", variant: "skip" });
  else if (skip === "mixed") chips.push({ label: "스킵 방지 일부", variant: "skip" });

  const hiddenAll = videos.every((v) => v.is_visible === false);
  const hiddenAny = videos.some((v) => v.is_visible === false);
  if (hiddenAll) chips.push({ label: "숨김", variant: "hidden" });
  else if (hiddenAny) chips.push({ label: "숨김 일부", variant: "hidden" });

  return chips;
}

export function courseTagFromTitle(title: string, maxLen = 6): string {
  const t = title.trim();
  if (!t) return "목록";
  if (t.length <= maxLen) return t;
  return `${t.slice(0, Math.max(1, maxLen - 1))}…`;
}