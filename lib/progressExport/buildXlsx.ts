import ExcelJS from "exceljs";
import type { ProgressExportSheetRow } from "@/lib/progressExport/buildRows";

const HEADERS = ["학년", "반", "이름", "할당 영상", "시청률(%)", "완료 여부"] as const;

export async function buildProgressExportXlsxBuffer(
  rows: ProgressExportSheetRow[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("진도율");

  sheet.addRow([...HEADERS]);
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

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

  sheet.columns = [
    { width: 10 },
    { width: 14 },
    { width: 18 },
    { width: 42 },
    { width: 12 },
    { width: 14 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}