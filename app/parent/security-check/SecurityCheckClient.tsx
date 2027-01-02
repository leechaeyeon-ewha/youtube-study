"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import LoadingSpinner from "@/components/LoadingSpinner";

const FAKE_ASSIGNMENT = "00000000-0000-4000-8000-000000000001";

type CheckRow = {
  item: string;
  expected: string;
  actual: string;
  pass: boolean;
};

function statusLabel(res: Response | null, err?: string): string {
  if (err) return `오류: ${err}`;
  if (!res) return "응답 없음";
  return `${res.status}`;
}

export default function SecurityCheckClient() {
  const { accessToken, profile, isReady, signOut } = useAuth();
  const [otherStudentId, setOtherStudentId] = useState("");
  const [rows, setRows] = useState<CheckRow[] | null>(null);
  const [running, setRunning] = useState(false);

  const runChecks = useCallback(async () => {
    if (!accessToken || !supabase) return;
    setRunning(true);
    setRows(null);
    const out: CheckRow[] = [];
    const authHeaders = { Authorization: `Bearer ${accessToken}` };

    try {
      const listRes = await fetch("/api/parent/children", { headers: authHeaders });
      const listOk = listRes.ok;
      let firstChildId: string | null = null;
      if (listOk) {
        const body = (await listRes.json()) as { children?: { id: string }[] };
        firstChildId = body.children?.[0]?.id ?? null;
      }
      out.push({
        item: "GET /api/parent/children",
        expected: "200",
        actual: statusLabel(listRes),
        pass: listRes.status === 200,
      });

      if (firstChildId) {
        const oneRes = await fetch(`/api/parent/children/${firstChildId}`, { headers: authHeaders });
        out.push({
          item: "GET /api/parent/children/[내 자녀]",
          expected: "200",
          actual: statusLabel(oneRes),
          pass: oneRes.status === 200,
        });
      } else {
        out.push({
          item: "GET /api/parent/children/[내 자녀]",
          expected: "200",
          actual: "연결된 자녀 없음",
          pass: false,
        });
      }

      const otherId = otherStudentId.trim();
      if (otherId) {
        const otherRes = await fetch(`/api/parent/children/${otherId}`, { headers: authHeaders });
        out.push({
          item: "입력한 다른 학생 번호",
          expected: "404",
          actual: statusLabel(otherRes),
          pass: otherRes.status === 404,
        });
      }

      const missingRes = await fetch(
        `/api/parent/children/00000000-0000-4000-8000-000000009999`,
        { headers: authHeaders }
      );
      out.push({
        item: "없는 학생 번호",
        expected: "404",
        actual: statusLabel(missingRes),
        pass: missingRes.status === 404,
      });

      const badRes = await fetch(`/api/parent/children/not-a-uuid`, { headers: authHeaders });
      out.push({
        item: "형식이 틀린 번호",
        expected: "404",
        actual: statusLabel(badRes),
        pass: badRes.status === 404,
      });

      const tables = [
        { name: "videos", from: "videos" },
        { name: "courses", from: "courses" },
        { name: "classes", from: "classes" },
        { name: "assignments", from: "assignments" },
        { name: "profiles(타인)", from: "profiles", filterOther: true },
        { name: "parent_accounts", from: "parent_accounts" },
        { name: "parent_students", from: "parent_students" },
      ] as const;

      for (const t of tables) {
        let count = -1;
        let denied = false;
        let errMsg = "";
        try {
          let q = supabase.from(t.from).select("id", { count: "exact", head: true });
          if ("filterOther" in t && t.filterOther && profile?.id) {
            q = q.neq("id", profile.id);
          }
          const { count: c, error } = await q;
          if (error) {
            denied = true;
            errMsg = error.message;
          } else {
            count = c ?? 0;
          }
        } catch (e) {
          denied = true;
          errMsg = e instanceof Error ? e.message : "거부";
        }
        const pass = denied || count === 0;
        out.push({
          item: `Supabase 직접 읽기: ${t.name}`,
          expected: "0줄 또는 거부",
          actual: denied ? `거부 (${errMsg.slice(0, 80)})` : `줄 수 ${count}`,
          pass,
        });
      }

      const currentName = profile?.full_name ?? "";
      const { data: updated, error: updErr } = await supabase
        .from("profiles")
        .update({ full_name: currentName })
        .eq("id", profile?.id ?? "")
        .select("id");
      const changed = updErr ? 0 : (updated?.length ?? 0);
      out.push({
        item: "내 profiles.full_name 동일값 저장",
        expected: "변경 0줄",
        actual: updErr ? `거부/오류` : `변경 ${changed}줄`,
        pass: updErr != null || changed === 0,
      });

      const writeApis: { path: string; body: Record<string, unknown> }[] = [
        { path: "/api/progress", body: { assignmentId: FAKE_ASSIGNMENT } },
        { path: "/api/watch-start", body: { assignmentId: FAKE_ASSIGNMENT } },
        { path: "/api/watch-segments", body: { assignmentId: FAKE_ASSIGNMENT, segments: [{ start_sec: 0, end_sec: 1 }] } },
        { path: "/api/watch-ensure-progress", body: { assignmentId: FAKE_ASSIGNMENT } },
        {
          path: "/api/watch-embed-log",
          body: {
            assignment_id: FAKE_ASSIGNMENT,
            video_id: "dQw4w9WgXcQ",
            event_kind: "error",
          },
        },
      ];

      for (const w of writeApis) {
        const res = await fetch(w.path, {
          method: "POST",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(w.body),
        });
        out.push({
          item: `POST ${w.path} (없는 과제)`,
          expected: "403",
          actual: statusLabel(res),
          pass: res.status === 403,
        });
      }

      const adminRes = await fetch("/api/admin/dashboard-bootstrap", { headers: authHeaders });
      out.push({
        item: "GET /api/admin/dashboard-bootstrap",
        expected: "401 또는 403",
        actual: statusLabel(adminRes),
        pass: adminRes.status === 401 || adminRes.status === 403,
      });

      const teacherRes = await fetch("/api/teacher/students", { headers: authHeaders });
      out.push({
        item: "GET /api/teacher/students",
        expected: "401 또는 403",
        actual: statusLabel(teacherRes),
        pass: teacherRes.status === 401 || teacherRes.status === 403,
      });

      const reportRes = await fetch("/api/report/me", { headers: authHeaders });
      out.push({
        item: "GET /api/report/me",
        expected: "403",
        actual: statusLabel(reportRes),
        pass: reportRes.status === 403,
      });
    } finally {
      setRows(out);
      setRunning(false);
    }
  }, [accessToken, otherStudentId, profile?.full_name, profile?.id]);

  if (!isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-100">학부모 보안 점검</h1>
        <div className="flex gap-2">
          <Link href="/parent" className="text-sm text-slate-600 underline dark:text-slate-300">
            학부모 홈
          </Link>
          <button
            type="button"
            className="text-sm text-slate-600 underline dark:text-slate-300"
            onClick={() => void signOut()}
          >
            로그아웃
          </button>
        </div>
      </div>

      <label className="block space-y-1 text-sm">
        <span className="text-slate-600 dark:text-slate-300">다른 학생 번호 (UUID, 선택)</span>
        <input
          className="w-full rounded border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-zinc-900"
          value={otherStudentId}
          onChange={(e) => setOtherStudentId(e.target.value)}
          placeholder="00000000-0000-0000-0000-000000000000"
        />
      </label>

      <button
        type="button"
        disabled={running || !accessToken}
        className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900"
        onClick={() => void runChecks()}
      >
        {running ? "점검 중…" : "점검 시작"}
      </button>

      {rows && (
        <div className="overflow-x-auto rounded border border-slate-200 dark:border-slate-700">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-100 dark:bg-zinc-800">
              <tr>
                <th className="px-3 py-2 font-medium">항목</th>
                <th className="px-3 py-2 font-medium">기대한 결과</th>
                <th className="px-3 py-2 font-medium">실제 결과</th>
                <th className="px-3 py-2 font-medium">통과/실패</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.item} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="px-3 py-2">{r.item}</td>
                  <td className="px-3 py-2">{r.expected}</td>
                  <td className="px-3 py-2">{r.actual}</td>
                  <td className="px-3 py-2">{r.pass ? "통과" : "실패"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}