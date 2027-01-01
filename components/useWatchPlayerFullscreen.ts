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

const FS_HISTORY_KEY = "watchPlayerFs";

export function useWatchPlayerFullscreen(hostRef: RefObject<HTMLElement | null>) {
  const [fsActive, setFsActive] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const pushedHistoryRef = useRef(false);

  const clearVisualFs = useCallback(async () => {
    setPseudoFs(false);
    if (getFullscreenElement()) {
      await exitWatchFullscreen();
    }
    unlockScreenOrientation();
    setFsActive(false);
  }, []);

  const enterFullscreen = useCallback(async () => {
    const host = hostRef.current;
    if (!host || fsActive) return;

    setFsActive(true);
    let nativeOk = false;
    if (canRequestElementFullscreen()) {
      nativeOk = await requestWatchFullscreen(host);
    }
    if (!nativeOk) {
      setPseudoFs(true);
    }
    void tryLockLandscape();

    if (!pushedHistoryRef.current) {
      history.pushState({ [FS_HISTORY_KEY]: true }, "");
      pushedHistoryRef.current = true;
    }
  }, [fsActive, hostRef]);

  const exitFullscreen = useCallback(
    async (fromPopState = false) => {
      await clearVisualFs();

      if (fromPopState) {
        pushedHistoryRef.current = false;
        return;
      }

      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        history.back();
      }
    },
    [clearVisualFs]
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!getFullscreenElement() && fsActive && !pseudoFs) {
        void clearVisualFs();
        pushedHistoryRef.current = false;
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, [fsActive, pseudoFs, clearVisualFs]);

  useEffect(() => {
    const onPopState = () => {
      if (fsActive || pseudoFs || getFullscreenElement()) {
        void exitFullscreen(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [fsActive, pseudoFs, exitFullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!fsActive && !pseudoFs && !getFullscreenElement()) return;
      e.preventDefault();
      void exitFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fsActive, pseudoFs, exitFullscreen]);

  useEffect(() => {
    if (!pseudoFs) return;
    document.body.classList.add("watch-fs-body-lock");
    return () => document.body.classList.remove("watch-fs-body-lock");
  }, [pseudoFs]);

  useEffect(() => {
    return () => {
      document.body.classList.remove("watch-fs-body-lock");
      void exitWatchFullscreen();
      unlockScreenOrientation();
    };
  }, []);

  return {
    fsActive,
    pseudoFs,
    isImmersive: fsActive || pseudoFs,
    enterFullscreen,
    exitFullscreen,
  };
}