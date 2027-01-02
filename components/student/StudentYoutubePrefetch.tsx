"use client";

import { useEffect } from "react";
import { prefetchYoutubeIframeApi } from "@/lib/youtubeIframeApi";

/** 학생 앱에서 한가할 때 YouTube IFrame API 스크립트를 미리 받아 둡니다. */
export default function StudentYoutubePrefetch() {
  useEffect(() => {
    const run = () => prefetchYoutubeIframeApi();
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(run, 1200);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}