/** iOS Safari 등 pseudo 전체 화면 — visualViewport + 패딩된 content box 기준 16:9 */
export function applyPseudoFsLayout(host: HTMLElement): void {
  const vv = window.visualViewport;
  const w = vv?.width ?? window.innerWidth;
  const h = vv?.height ?? window.innerHeight;
  const top = vv?.offsetTop ?? 0;
  const left = vv?.offsetLeft ?? 0;

  host.style.setProperty("--watch-fs-offset-top", `${top}px`);
  host.style.setProperty("--watch-fs-offset-left", `${left}px`);
  host.style.setProperty("--watch-fs-width", `${w}px`);
  host.style.setProperty("--watch-fs-height", `${h}px`);

  const measure = () => {
    const innerW = host.clientWidth;
    const innerH = host.clientHeight;
    if (innerW <= 0 || innerH <= 0) return;

    const playerW = Math.min(innerW, (innerH * 16) / 9);
    const playerH = Math.min(innerH, (innerW * 9) / 16);
    host.style.setProperty("--watch-fs-player-w", `${playerW}px`);
    host.style.setProperty("--watch-fs-player-h", `${playerH}px`);
  };

  measure();
  requestAnimationFrame(measure);
}

export function clearPseudoFsLayout(host: HTMLElement): void {
  const keys = [
    "--watch-fs-offset-top",
    "--watch-fs-offset-left",
    "--watch-fs-width",
    "--watch-fs-height",
    "--watch-fs-player-w",
    "--watch-fs-player-h",
  ] as const;
  for (const key of keys) host.style.removeProperty(key);
}