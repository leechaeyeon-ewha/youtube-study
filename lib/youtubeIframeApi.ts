function getPageOrigin(): string {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

function getOriginFromIframeApiScript(script: HTMLScriptElement): string | null {
  try {
    return new URL(script.src).searchParams.get("origin");
  } catch {
    return null;
  }
}

export function resetYoutubeIframeApiState(): void {
  document.querySelectorAll('script[src*="youtube.com/iframe_api"]').forEach((el) => el.remove());
  delete window.YT;
  delete window.onYouTubeIframeAPIReady;
}

/** 학생 화면 idle 시 미리 호출해 두면 시청 페이지에서 API 대기가 줄어듭니다. */
export function prefetchYoutubeIframeApi(): void {
  if (typeof window === "undefined") return;
  void loadYoutubeIframeApi().catch(() => {});
}

export function loadYoutubeIframeApi(): Promise<NonNullable<Window["YT"]>> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));

  const origin = getPageOrigin();
  const scriptSrc = origin
    ? `https://www.youtube.com/iframe_api?origin=${encodeURIComponent(origin)}`
    : "https://www.youtube.com/iframe_api";

  const existing = document.querySelector(
    'script[src*="youtube.com/iframe_api"]'
  ) as HTMLScriptElement | null;

  if (existing) {
    const scriptOrigin = getOriginFromIframeApiScript(existing);
    if (origin && scriptOrigin !== origin) {
      resetYoutubeIframeApiState();
    } else if (window.YT?.Player) {
      return Promise.resolve(window.YT);
    } else {
      return new Promise((resolve, reject) => {
        const check = () => (window.YT?.Player ? resolve(window.YT!) : setTimeout(check, 50));
        check();
        setTimeout(() => {
          if (!window.YT?.Player) reject(new Error("YT not loaded"));
        }, 15000);
      });
    }
  }

  if (window.YT?.Player) return Promise.resolve(window.YT);

  return new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = scriptSrc;
    tag.async = true;
    if (origin) tag.dataset.ytOrigin = origin;
    const firstScript = document.getElementsByTagName("script")[0];
    firstScript?.parentNode?.insertBefore(tag, firstScript);

    window.onYouTubeIframeAPIReady = () => {
      if (window.YT) resolve(window.YT);
      else reject(new Error("YT not loaded"));
    };

    tag.onerror = () => reject(new Error("Failed to load YouTube API"));
  });
}
