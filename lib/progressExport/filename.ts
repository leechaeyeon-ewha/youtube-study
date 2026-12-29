/** 한국(Asia/Seoul) 기준 날짜 파일명 및 Content-Disposition */

import type { ProgressExportTargetMeta } from "@/lib/progressExport/resolveStudents";

export function progressExportKoreaDateString(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** 엑셀 상단 표시용 (한국 시간대) */
export function progressExportKoreaDateLabel(now = new Date()): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(now);
}

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\x00-\x1f]/g;

export function sanitizeProgressExportFilenamePart(part: string): string {
  const trimmed = part.replace(INVALID_FILENAME_CHARS, "_").trim();
  return trimmed.length > 0 ? trimmed.slice(0, 80) : "_";
}

export function buildProgressExportFilename(
  target: ProgressExportTargetMeta,
  role: "admin" | "teacher",
  now = new Date()
): string {
  const date = progressExportKoreaDateString(now);
  const prefix = "진도율";

  if (target.kind === "all") {
    const scope = role === "teacher" ? "담당전체" : "전체";
    return `${prefix}_${sanitizeProgressExportFilenamePart(scope)}_${date}.xlsx`;
  }

  if (target.kind === "classes") {
    const titles = target.classTitles.map(sanitizeProgressExportFilenamePart);
    if (titles.length === 1) {
      return `${prefix}_${titles[0]}_${date}.xlsx`;
    }
    const rest = titles.length - 1;
    return `${prefix}_${titles[0]}_외${rest}개반_${date}.xlsx`;
  }

  const names = target.studentLabels.map(sanitizeProgressExportFilenamePart);
  if (names.length === 1) {
    return `${prefix}_${names[0]}_${date}.xlsx`;
  }
  const rest = names.length - 1;
  return `${prefix}_${names[0]}_외${rest}명_${date}.xlsx`;
}

export function progressExportContentDisposition(filename: string): string {
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="progress-export.xlsx"; filename*=UTF-8''${encoded}`;
}