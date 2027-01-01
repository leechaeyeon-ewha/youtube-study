"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  canRequestElementFullscreen,
  exitWatchFullscreen,
  getFullscreenElement,
  requestWatchFullscreen,
  tryLockLandscape,
  unlockScreenOrientation,
} from "@/lib/watchFullscreen";
import { applyImmersiveFsLayout, clearImmersiveFsLayout } from "@/lib/watchPseudoFsLayout";
import {
  forceUnlockWatchPageScroll,
  lockWatchPageScroll,
  unlockWatchPageScroll,
} from "@/lib/watchFsScrollLock";

const FS_HISTORY_KEY = "watchPlayerFs";

export function useWatchPlayerFullscreen(hostRef: RefObject<HTMLElement | null>) {
  const [fsActive, setFsActive] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const pushedHistoryRef = useRef(false);
  const fsActiveRef = useRef(false);
  const pseudoFsRef = useRef(false);
  const releasingRef = useRef(false);

  useEffect(() => {
    fsActiveRef.current = fsActive;
  }, [fsActive]);

  useEffect(() => {
    pseudoFsRef.current = pseudoFs;
  }, [pseudoFs]);

  const clearVisualFs = useCallback(async () => {
    const host = hostRef.current;
    if (host) clearImmersiveFsLayout(host);
    setPseudoFs(false);
    pseudoFsRef.current = false;
    if (getFullscreenElement()) {
      await exitWatchFullscreen();
    }
    unlockScreenOrientation();
    setFsActive(false);
    fsActiveRef.current = false;
  }, [hostRef]);

  const finishHistoryPop = useCallback((consumedByPopstate: boolean) => {
    if (consumedByPopstate) {
      pushedHistoryRef.current = false;
      return;
    }
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      history.back();
    }
  }, []);

  const releaseFullscreen = useCallback(
    async (fromPopstate: boolean) => {
      if (releasingRef.current) return;
      const immersive =
        fsActiveRef.current || pseudoFsRef.current || getFullscreenElement() != null;
      if (!immersive) return;

      releasingRef.current = true;
      try {
        await clearVisualFs();
        finishHistoryPop(fromPopstate);
      } finally {
        releasingRef.current = false;
      }
    },
    [clearVisualFs, finishHistoryPop]
  );

  const enterFullscreen = useCallback(async () => {
    const host = hostRef.current;
    if (!host || fsActiveRef.current || pseudoFsRef.current) return;

    setFsActive(true);
    fsActiveRef.current = true;
    let nativeOk = false;
    if (canRequestElementFullscreen()) {
      nativeOk = await requestWatchFullscreen(host);
    }
    if (!nativeOk) {
      setPseudoFs(true);
      pseudoFsRef.current = true;
    }
    void tryLockLandscape();

    if (!pushedHistoryRef.current) {
      history.pushState({ [FS_HISTORY_KEY]: true }, "");
      pushedHistoryRef.current = true;
    }
  }, [hostRef]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (getFullscreenElement()) return;
      if (fsActiveRef.current || pseudoFsRef.current) {
        void releaseFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, [releaseFullscreen]);

  useEffect(() => {
    const onPopState = () => {
      if (fsActiveRef.current || pseudoFsRef.current || getFullscreenElement()) {
        void releaseFullscreen(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [releaseFullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!fsActiveRef.current && !pseudoFsRef.current && !getFullscreenElement()) return;
      e.preventDefault();
      void releaseFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [releaseFullscreen]);

  useEffect(() => {
    if (!pseudoFs && !fsActive) return;
    lockWatchPageScroll();
    const onPageHide = () => forceUnlockWatchPageScroll();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      unlockWatchPageScroll();
    };
  }, [pseudoFs, fsActive]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const shouldLayout = () =>
      pseudoFsRef.current || getFullscreenElement() === host;

    const sync = () => {
      if (shouldLayout()) applyImmersiveFsLayout(host);
      else clearImmersiveFsLayout(host);
    };

    if (!pseudoFs && !fsActive) {
      clearImmersiveFsLayout(host);
      return;
    }

    sync();

    const onFullscreenChange = () => sync();
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);

    const vv = window.visualViewport;
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);

    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      if (!shouldLayout()) clearImmersiveFsLayout(host);
    };
  }, [pseudoFs, fsActive, hostRef]);

  useEffect(() => {
    return () => {
      forceUnlockWatchPageScroll();
      void exitWatchFullscreen();
      unlockScreenOrientation();
    };
  }, []);

  return {
    fsActive,
    pseudoFs,
    isImmersive: fsActive || pseudoFs,
    enterFullscreen,
    exitFullscreen: releaseFullscreen,
  };
}