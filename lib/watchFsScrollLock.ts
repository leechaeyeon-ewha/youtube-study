let lockedScrollY = 0;
let lockCount = 0;

let savedHtmlBackground = "";
let savedBodyBackground = "";
let savedThemeColor: string | null = null;
let themeMetaEl: HTMLMetaElement | null = null;

const FS_CHROME_BG = "#000000";
const FS_THEME_COLOR = "#000000";

function getThemeColorMeta(): HTMLMetaElement | null {
  if (typeof document === "undefined") return null;
  if (themeMetaEl && themeMetaEl.isConnected) return themeMetaEl;
  const existing = document.querySelector('meta[name="theme-color"]');
  if (existing instanceof HTMLMetaElement) {
    themeMetaEl = existing;
    return themeMetaEl;
  }
  const created = document.createElement("meta");
  created.setAttribute("name", "theme-color");
  document.head.appendChild(created);
  themeMetaEl = created;
  return themeMetaEl;
}

function applyWatchFsChrome(): void {
  const html = document.documentElement;
  const body = document.body;
  savedHtmlBackground = html.style.backgroundColor;
  savedBodyBackground = body.style.backgroundColor;
  html.style.backgroundColor = FS_CHROME_BG;
  body.style.backgroundColor = FS_CHROME_BG;

  const meta = getThemeColorMeta();
  if (meta) {
    savedThemeColor = meta.getAttribute("content");
    meta.setAttribute("content", FS_THEME_COLOR);
  }
}

function restoreWatchFsChrome(): void {
  const html = document.documentElement;
  const body = document.body;
  html.style.backgroundColor = savedHtmlBackground;
  body.style.backgroundColor = savedBodyBackground;

  const meta = getThemeColorMeta();
  if (meta) {
    if (savedThemeColor != null && savedThemeColor !== "") {
      meta.setAttribute("content", savedThemeColor);
    } else {
      meta.removeAttribute("content");
    }
  }
  savedThemeColor = null;
}

export function lockWatchPageScroll(): void {
  if (typeof document === "undefined") return;
  if (lockCount === 0) {
    lockedScrollY = window.scrollY;
    applyWatchFsChrome();
    document.documentElement.classList.add("watch-fs-body-lock");
    document.body.classList.add("watch-fs-body-lock");
    document.body.style.position = "fixed";
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
  }
  lockCount += 1;
}

export function unlockWatchPageScroll(): void {
  if (typeof document === "undefined") return;
  if (lockCount <= 0) return;
  lockCount -= 1;
  if (lockCount > 0) return;

  document.documentElement.classList.remove("watch-fs-body-lock");
  document.body.classList.remove("watch-fs-body-lock");
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  restoreWatchFsChrome();
  window.scrollTo(0, lockedScrollY);
}

/** unmount·비정상 종료 시 chrome·스크롤 잠금 강제 해제 */
export function forceUnlockWatchPageScroll(): void {
  if (typeof document === "undefined") return;
  lockCount = 0;
  document.documentElement.classList.remove("watch-fs-body-lock");
  document.body.classList.remove("watch-fs-body-lock");
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  restoreWatchFsChrome();
}