"use client";

import Link from "next/link";
import PrefetchLink from "@/components/PrefetchLink";
import StudentCover from "@/components/student/StudentCover";
import { warmStudentAssignmentsList } from "@/lib/pageWarmup";
import type { CoverColorClass } from "@/lib/student/studentCover";
import type { PlaylistCard, StudentAssignmentRow } from "@/lib/student/assignmentModel";
import { missionCtaLabel, missionProgressDisplayPercent } from "@/lib/student/todayMission";

function PlGoIcon() {
  return (
    <svg className="stu-pl-go-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

export default function StudentPlaylistCard({
  playlist,
  colorClass,
  allDone,
  continueAssignment,
}: {
  playlist: PlaylistCard;
  colorClass: CoverColorClass;
  allDone: boolean;
  continueAssignment: StudentAssignmentRow | null;
}) {
  const playlistHref = `/student/playlist/${encodeURIComponent(playlist.id)}`;
  const pct =
    playlist.videoCount > 0 ? Math.round((playlist.completedCount / playlist.videoCount) * 100) : 0;

  if (allDone) {
    return (
      <PrefetchLink
        href={playlistHref}
        warmUp={warmStudentAssignmentsList}
        className="stu-pl-card stu-pl-card-done"
      >
        <StudentCover colorClass={colorClass} titlePlacement="hidden" className="stu-pl-cover" />
        <span className="stu-pl-info">
          <b className="stu-pl-title">{playlist.title}</b>
          <small>{playlist.videoCount}강</small>
        </span>
        <span className="chip ok dot shrink-0">완료</span>
      </PrefetchLink>
    );
  }

  const continueTitle = continueAssignment?.videos?.title ?? "";
  const started =
    continueAssignment != null && missionProgressDisplayPercent(continueAssignment) > 0;
  const continueLabel = continueAssignment ? missionCtaLabel(continueAssignment) : "시작하기";
  const watchHref =
    continueAssignment != null
      ? `/watch/${encodeURIComponent(continueAssignment.id)}`
      : playlistHref;

  return (
    <article className="stu-pl-card stu-pl-card-doing">
      <PrefetchLink href={playlistHref} warmUp={warmStudentAssignmentsList} className="stu-pl-card-main">
        <span className="stu-pl-top">
          <StudentCover colorClass={colorClass} titlePlacement="hidden" className="stu-pl-cover" />
          <span className="stu-pl-info">
            <b className="stu-pl-title">{playlist.title}</b>
            <small>{playlist.videoCount}강</small>
          </span>
          {playlist.hasPriority ? (
            <span className="chip accent dot shrink-0">우선</span>
          ) : (
            <span className="stu-pl-top-spacer" aria-hidden />
          )}
        </span>
        {playlist.videoCount > 0 ? (
          <span className="stu-pl-prog">
            <span className="meter">
              <i style={{ width: `${pct}%` }} />
            </span>
            <span className="tnum">
              {playlist.completedCount} / {playlist.videoCount}강
            </span>
          </span>
        ) : null}
      </PrefetchLink>
      {continueAssignment?.videos ? (
        <PlNextRow href={watchHref} continueTitle={continueTitle} started={started} continueLabel={continueLabel} />
      ) : null}
    </article>
  );
}

function PlNextRow({
  href,
  continueTitle,
  started,
  continueLabel,
}: {
  href: string;
  continueTitle: string;
  started: boolean;
  continueLabel: string;
}) {
  return (
    <Link href={href} className="stu-pl-next">
      <span className="stu-pl-next-t">
        <small>{started ? "보던 강" : "다음 강"}</small>
        <span className="stu-pl-next-title">{continueTitle}</span>
      </span>
      <span className="stu-pl-go">
        {continueLabel}
        <PlGoIcon />
      </span>
    </Link>
  );
}