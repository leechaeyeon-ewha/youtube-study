import ExcelJS from "exceljs";
import { ACADEMY_DISPLAY_NAME } from "@/lib/academyBranding";
import type { ProgressExportSheetRow } from "@/lib/progressExport/buildRows";
import { progressExportKoreaDateLabel } from "@/lib/progressExport/filename";
import type { ProgressExportLogo } from "@/lib/progressExport/loadLogo";

const HEADERS = ["학년", "반", "이름", "할당 영상", "시청률(%)", "완료 여부"] as const;

export const PROGRESS_EXPORT_HEADER_ROW = 5;
const PROGRESS_EXPORT_DATA_START_ROW = PROGRESS_EXPORT_HEADER_ROW + 1;

const COLUMN_WIDTHS = [10, 14, 18, 42, 12, 14] as const;

const LOGO_MAX_WIDTH_PX = 220;

function fitLogoSize(
  naturalWidth: number,
  naturalHeight: number,
  maxWidthPx: number
): { width: number; height: number } {
  const scale = maxWidthPx / naturalWidth;
  return {
    width: Math.round(maxWidthPx),
    height: Math.round(naturalHeight * scale),
  };
}

export type BuildProgressExportXlsxOptions = {
  logo?: ProgressExportLogo | null;
  downloadDateLabel?: string;
};

export async function buildProgressExportXlsxBuffer(
  rows: ProgressExportSheetRow[],
  options: BuildProgressExportXlsxOptions = {}
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("진도율");

  sheet.columns = COLUMN_WIDTHS.map((width) => ({ width }));

  const downloadLabel = options.downloadDateLabel ?? progressExportKoreaDateLabel();

  sheet.getRow(1).height = 18;
  sheet.mergeCells(`A2:F2`);
  const nameCell = sheet.getCell("A2");
  nameCell.value = ACADEMY_DISPLAY_NAME;
  nameCell.font = { bold: true, size: 14 };
  nameCell.alignment = { vertical: "middle" };

  sheet.mergeCells(`A3:F3`);
  const dateCell = sheet.getCell("A3");
  dateCell.value = `다운로드: ${downloadLabel}`;
  dateCell.font = { size: 11 };
  dateCell.alignment = { vertical: "middle" };

  sheet.getRow(4).height = 10;

  const headerRow = sheet.getRow(PROGRESS_EXPORT_HEADER_ROW);
  headerRow.values = [...HEADERS];
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };

  const logo = options.logo ?? null;
  if (logo) {
    const { width, height } = fitLogoSize(logo.width, logo.height, LOGO_MAX_WIDTH_PX);
    const imageId = workbook.addImage({
      base64: logo.buffer.toString("base64"),
      extension: "png",
    });
    sheet.addImage(imageId, {
      tl: { col: 0, row: 0 },
      ext: { width, height },
    });
    const rowHeightPt = Math.max(18, Math.min(120, height * 0.72));
    sheet.getRow(1).height = rowHeightPt;
  }

  for (const row of rows) {
    const excelRow = sheet.addRow([
      row.grade,
      row.classTitle,
      row.name,
      row.videoTitle,
      row.watchPercent,
      row.completion,
    ]);
    excelRow.getCell(5).numFmt = "0";
  }

  sheet.views = [
    {
      state: "frozen",
      ySplit: PROGRESS_EXPORT_HEADER_ROW,
      activeCell: `A${PROGRESS_EXPORT_DATA_START_ROW}`,
    },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}