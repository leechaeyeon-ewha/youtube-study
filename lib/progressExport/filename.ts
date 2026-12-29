/** 한국(Asia/Seoul) 기준 날짜 파일명 및 Content-Disposition */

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

export function progressExportFilename(now = new Date()): string {
  return `진도율_${progressExportKoreaDateString(now)}.xlsx`;
}

export function progressExportContentDisposition(filename: string): string {
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="progress-export.xlsx"; filename*=UTF-8''${encoded}`;
}