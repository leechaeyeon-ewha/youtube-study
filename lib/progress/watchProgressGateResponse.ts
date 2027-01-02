import { NextResponse } from "next/server";
import type { WatchProgressGate } from "@/lib/progress/studentWatchService";

export function jsonIfWatchProgressBlocked(gate: WatchProgressGate): NextResponse | null {
  if (gate === "db_error") {
    return NextResponse.json({ error: "역할을 확인하지 못했습니다." }, { status: 500 });
  }
  if (gate === "ok") return null;
  return NextResponse.json({ error: "접근할 수 없습니다." }, { status: 403 });
}