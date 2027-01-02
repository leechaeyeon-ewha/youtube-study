import { NextResponse } from "next/server";
import { requireParent } from "@/lib/auth/requireParent";
import { getParentChildIfLinked } from "@/lib/parent/parentChildren";
import { createServiceSupabase } from "@/lib/progress/studentWatchService";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

type RouteContext = { params: Promise<{ studentId: string }> };

export async function GET(req: Request, context: RouteContext) {
  const auth = await requireParent(req);
  if (auth.kind === "unauthorized") {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401, headers: PRIVATE_NO_STORE });
  }
  if (auth.kind === "forbidden") {
    return NextResponse.json({ error: "접근할 수 없습니다." }, { status: 403, headers: PRIVATE_NO_STORE });
  }
  if (auth.kind === "server_error") {
    return NextResponse.json({ error: "서버 오류가 발생했습니다." }, { status: 500, headers: PRIVATE_NO_STORE });
  }
  if (!auth.mayReadChildData) {
    return NextResponse.json(
      { error: "비밀번호를 변경한 뒤 이용할 수 있습니다." },
      { status: 403, headers: PRIVATE_NO_STORE }
    );
  }

  const { studentId } = await context.params;

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500, headers: PRIVATE_NO_STORE });
  }

  const { data, error, notFound } = await getParentChildIfLinked(service, auth.user.id, studentId);
  if (error) {
    return NextResponse.json({ error: "자녀 정보를 불러오지 못했습니다." }, { status: 500, headers: PRIVATE_NO_STORE });
  }
  if (notFound || !data) {
    return NextResponse.json({ error: "해당 학생을 찾을 수 없습니다." }, { status: 404, headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json(data, { headers: PRIVATE_NO_STORE });
}