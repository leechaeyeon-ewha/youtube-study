import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/auth/requireRole";
import {
  createProgressExportServiceClient,
  runProgressExport,
} from "@/lib/progressExport/runExport";
import type { ProgressExportRequestBody } from "@/lib/progressExport/resolveStudents";

export async function POST(req: Request) {
  const teacher = await requireTeacher(req);
  if (!teacher) {
    return NextResponse.json({ error: "강사만 접근할 수 있습니다." }, { status: 401 });
  }

  const supabase = createProgressExportServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500 });
  }

  let body: ProgressExportRequestBody;
  try {
    body = (await req.json()) as ProgressExportRequestBody;
  } catch {
    return NextResponse.json({ error: "요청 본문을 읽을 수 없습니다." }, { status: 400 });
  }

  const result = await runProgressExport(supabase, body, "teacher", teacher.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status });
  }

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": result.contentDisposition,
      "Cache-Control": "no-store",
    },
  });
}