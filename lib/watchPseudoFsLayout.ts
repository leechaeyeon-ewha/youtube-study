/** 전체 화면(pseudo·네이티브) 공통 — 바깥은 화면 전체, 안쪽만 safe-area·진도 막대 반영 16:9 */

export const WATCH_FS_PROGRESS_BAR_PX = 4;

let safeProbe: HTMLDivElement | null = null;

export function readWatchSafeAreaInsets(): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  if (typeof document === "undefined") {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  if (!safeProbe) {
    safeProbe = document.createElement("div");
    safeProbe.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;padding:" +
      "env(safe-area-inset-top) env(safe-area-inset-right) " +
      "env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.documentElement.appendChild(safeProbe);
  }
  const s = getComputedStyle(safeProbe);
  return {
    top: parseFloat(s.paddingTop) || 0,
    right: parseFloat(s.paddingRight) || 0,
    bottom: parseFloat(s.paddingBottom) || 0,
    left: parseFloat(s.paddingLeft) || 0,
  };
}

export function applyImmersiveFsLayout(host: HTMLElement): void {
  const safe = readWatchSafeAreaInsets();
  const availW = Math.max(0, window.innerWidth - safe.left - safe.right);
  const availH = Math.max(
    0,
    window.innerHeight - safe.top - safe.bottom - WATCH_FS_PROGRESS_BAR_PX
  );

  const playerW = Math.min(availW, (availH * 16) / 9);
  const playerH = Math.min(availH, (availW * 9) / 16);

  host.style.setProperty("--watch-fs-safe-top", `${safe.top}px`);
  host.style.setProperty("--watch-fs-safe-right", `${safe.right}px`);
  host.style.setProperty("--watch-fs-safe-bottom", `${safe.bottom}px`);
  host.style.setProperty("--watch-fs-safe-left", `${safe.left}px`);
  host.style.setProperty("--watch-fs-player-w", `${playerW}px`);
  host.style.setProperty("--watch-fs-player-h", `${playerH}px`);
}

export function clearImmersiveFsLayout(host: HTMLElement): void {
  const keys = [
    "--watch-fs-safe-top",
    "--watch-fs-safe-right",
    "--watch-fs-safe-bottom",
    "--watch-fs-safe-left",
    "--watch-fs-player-w",
    "--watch-fs-player-h",
    "--watch-fs-offset-top",
    "--watch-fs-offset-left",
    "--watch-fs-width",
    "--watch-fs-height",
  ] as const;
  for (const key of keys) host.style.removeProperty(key);
}

/** @deprecated use applyImmersiveFsLayout */
export const applyPseudoFsLayout = applyImmersiveFsLayout;
/** @deprecated use clearImmersiveFsLayout */
export const clearPseudoFsLayout = clearImmersiveFsLayout;