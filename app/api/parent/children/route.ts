import { NextResponse } from "next/server";
import { requireParent } from "@/lib/auth/requireParent";
import { listActiveParentChildren } from "@/lib/parent/parentChildren";
import { createServiceSupabase } from "@/lib/progress/studentWatchService";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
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

  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "서버 설정이 없습니다." }, { status: 500, headers: PRIVATE_NO_STORE });
  }

  const { data, error } = await listActiveParentChildren(service, auth.user.id);
  if (error) {
    return NextResponse.json({ error: "자녀 목록을 불러오지 못했습니다." }, { status: 500, headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json({ children: data }, { headers: PRIVATE_NO_STORE });
}