/** 전체 화면 API 사용 가능 여부 (div 요소, iOS·인앱 브라우저는 대부분 false) */
export function canRequestElementFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { fullscreenEnabled?: boolean };
  if (doc.fullscreenEnabled === false) return false;
  return typeof getRequestFullscreen(document.createElement("div")) === "function";
}

function getRequestFullscreen(el: HTMLElement): (() => Promise<void>) | null {
  const e = el as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void>;
  };
  if (typeof e.requestFullscreen === "function") return () => e.requestFullscreen!();
  if (typeof e.webkitRequestFullscreen === "function") return () => e.webkitRequestFullscreen!();
  return null;
}

function getExitFullscreen(): (() => Promise<void>) | null {
  const doc = document as Document & {
    exitFullscreen?: () => Promise<void>;
    webkitExitFullscreen?: () => Promise<void>;
  };
  if (typeof doc.exitFullscreen === "function") return () => doc.exitFullscreen!();
  if (typeof doc.webkitExitFullscreen === "function") return () => doc.webkitExitFullscreen!();
  return null;
}

export function getFullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export async function requestWatchFullscreen(el: HTMLElement): Promise<boolean> {
  const fn = getRequestFullscreen(el);
  if (!fn) return false;
  try {
    await fn();
    return getFullscreenElement() === el;
  } catch {
    return false;
  }
}

export async function exitWatchFullscreen(): Promise<void> {
  const fn = getExitFullscreen();
  if (!fn) return;
  try {
    await fn();
  } catch {
    // ignore
  }
}

/** 뷰포트 짧은 변(px) — 회전·폴드 접힘에도 맞춤 */
export function viewportShortSidePx(): number {
  if (typeof window === "undefined") return 0;
  return Math.min(window.innerWidth, window.innerHeight);
}

/** 짧은 변 600px 미만만 가로 고정 (일반 휴대폰·접은 폴드) */
export function shouldAttemptLandscapeLock(): boolean {
  return viewportShortSidePx() > 0 && viewportShortSidePx() < 600;
}

type OrientationLockable = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

export async function tryLockLandscape(): Promise<void> {
  if (!shouldAttemptLandscapeLock()) return;
  try {
    const orientation = screen.orientation as OrientationLockable | undefined;
    if (orientation && typeof orientation.lock === "function") {
      await orientation.lock("landscape");
    }
  } catch {
    // ignore — 정책·기기별 미지원
  }
}

export function unlockScreenOrientation(): void {
  try {
    const orientation = screen.orientation as OrientationLockable | undefined;
    if (orientation && typeof orientation.unlock === "function") {
      orientation.unlock();
    }
  } catch {
    // ignore
  }
}