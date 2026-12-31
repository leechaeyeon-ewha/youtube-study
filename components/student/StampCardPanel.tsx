import type { CSSProperties } from "react";
import Link from "next/link";
import { getWeekLabelKst } from "@/lib/weekLabel";
import { buildWeeklyStampTasks, stampTiltDeg, type StampTask } from "@/lib/student/stampCard";

const STATE_LABEL: Record<StampTask["state"], string> = {
  done: "끝까지 봄",
  doing: "보는 중",
  todo: "아직 안 봄",
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <path d="M5 12.5 10 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path
        d="M12 3.5 14.4 9.5 21 10.2 16.2 14.5 17.5 21 12 17.8 6.5 21 7.8 14.5 3 10.2 9.6 9.5Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function StampCardPanel({ tasks }: { tasks: StampTask[] }) {
  const weekLabel = getWeekLabelKst();

  if (tasks.length === 0) {
    return (
      <div className="panel lift stampcard stu-stampcard">
        <div className="sc-head">
          <div>
            <b>이번 주 과제가 없어요</b>
            <span>새 과제가 오면 여기에 도장 칸이 생겨요</span>
          </div>
          <p className="sc-kicker">
            {weekLabel}
            <br />
            도장 카드
          </p>
        </div>
      </div>
    );
  }

  const done = tasks.filter((t) => t.state === "done").length;
  const all = tasks.length;
  const full = done === all;
  const sub = full
    ? "이번 주 과제를 다 끝냈어요"
    : `아직 ${all - done}개 남았어요`;

  return (
    <div className="panel lift stampcard stu-stampcard">
      <div className="sc-head">
        <div>
          <b>
            이번 주 과제 {done} / {all}
          </b>
          <span>{sub}</span>
        </div>
        <p className="sc-kicker">
          {weekLabel}
          <br />
          도장 카드
        </p>
      </div>
      <div className="stamps">
        {tasks.map((t, i) => (
          <Link
            key={t.assignmentId}
            href={`/watch/${encodeURIComponent(t.assignmentId)}`}
            className={`sc-slot ${t.state}`}
            aria-label={`${t.label} · ${t.state === "doing" ? `${t.percent}% 봤어요` : STATE_LABEL[t.state]}`}
          >
            <span
              className="sc-stamp"
              style={
                {
                  "--r": `${stampTiltDeg(t.tiltKey)}deg`,
                  "--p": String(t.percent),
                } as CSSProperties & Record<`--${string}`, string>
              }
            >
              {t.state === "done" ? (
                <>
                  <CheckIcon />
                  <em>완료</em>
                </>
              ) : t.state === "doing" ? (
                <em>{t.percent}%</em>
              ) : (
                <em>{i + 1}</em>
              )}
            </span>
            <small>{t.label}</small>
            <span className="sr-only">{STATE_LABEL[t.state]}</span>
          </Link>
        ))}
        <div className={`sc-slot reward${full ? " done" : ""}`}>
          <span className="sc-stamp" aria-hidden>
            <StarIcon />
          </span>
          <small>{full ? "이번 주 완주!" : "다 모으면 완주"}</small>
        </div>
      </div>
    </div>
  );
}

export function buildStampTasksFromWeekly(
  weeklyAssignments: Parameters<typeof buildWeeklyStampTasks>[0]
): StampTask[] {
  return buildWeeklyStampTasks(weeklyAssignments);
}