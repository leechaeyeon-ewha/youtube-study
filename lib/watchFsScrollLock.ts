let lockedScrollY = 0;
let lockCount = 0;

export function lockWatchPageScroll(): void {
  if (typeof document === "undefined") return;
  if (lockCount === 0) {
    lockedScrollY = window.scrollY;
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
  window.scrollTo(0, lockedScrollY);
}