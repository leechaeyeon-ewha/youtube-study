import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildProgressExportSheetRows } from "@/lib/progressExport/buildRows";
import { buildProgressExportXlsxBuffer } from "@/lib/progressExport/buildXlsx";
import { loadProgressExportLogo } from "@/lib/progressExport/loadLogo";
import { fetchAllAssignmentsForProgressExport } from "@/lib/progressExport/fetchAssignments";
import {
  buildProgressExportFilename,
  progressExportContentDisposition,
} from "@/lib/progressExport/filename";
import { fetchAllClasses } from "@/lib/supabasePaginatedFetch";
import {
  resolveProgressExportStudents,
  type ProgressExportRequestBody,
} from "@/lib/progressExport/resolveStudents";

export async function runProgressExport(
  supabase: SupabaseClient,
  body: ProgressExportRequestBody,
  role: "admin" | "teacher",
  teacherId?: string
): Promise<
  | { ok: true; buffer: Buffer; filename: string; contentDisposition: string }
  | { ok: false; message: string; status: number }
> {
  const resolved = await resolveProgressExportStudents(supabase, body, role, teacherId);
  if (!resolved.ok) {
    return { ok: false, message: resolved.message, status: resolved.status };
  }

  const { data: assignments, error } = await fetchAllAssignmentsForProgressExport(
    supabase,
    resolved.students.map((s) => s.id)
  );
  if (error) {
    return {
      ok: false,
      message: "배정 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      status: 500,
    };
  }

  const { data: classRows, error: classError } = await fetchAllClasses(supabase, "id, title");
  if (classError) {
    return {
      ok: false,
      message: "반 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      status: 500,
    };
  }
  const classTitleById = new Map<string, string>();
  for (const row of classRows as { id: string; title: string }[]) {
    classTitleById.set(row.id, row.title?.trim() ?? "");
  }

  const sheetRows = buildProgressExportSheetRows(
    resolved.students,
    assignments,
    classTitleById
  );
  const logo = await loadProgressExportLogo();

  let buffer: Buffer;
  try {
    buffer = await buildProgressExportXlsxBuffer(sheetRows, { logo });
  } catch {
    return { ok: false, message: "엑셀 파일을 만들지 못했습니다.", status: 500 };
  }

  const filename = buildProgressExportFilename(resolved.target, role);
  return {
    ok: true,
    buffer,
    filename,
    contentDisposition: progressExportContentDisposition(filename),
  };
}

export function createProgressExportServiceClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey);
}