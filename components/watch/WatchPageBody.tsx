"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { isAssignmentEffectivelyComplete } from "@/lib/assignmentCompletion";
import {
  buildPlaylistCards,
  getPlaylistIdForAssignment,
  STANDALONE_PLAYLIST_ID,
  type StudentAssignmentRow,
} from "@/lib/student/assignmentModel";
import StudentCover from "@/components/student/StudentCover";
import {
  buildPlaylistCoverColorMap,
  formatPlaybackClock,
  formatVideoDurationMinutes,
  getPlaylistCoverColorClass,
} from "@/lib/student/studentCover";
import { sortStudentPlaylistCards, type ListSortOption } from "@/lib/listSort";
import {
  formatWatchProgressLabel,
  formatWatchSequencePositionLabel,
  sortWatchLectureRows,
} from "@/lib/student/watchSequence";

export type WatchListPanel = "priority" | "standalone" | "playlists";

function resolveInitialPanel(
  row: StudentAssignmentRow,
  visible: readonly StudentAssignmentRow[]
): WatchListPanel {
  const courseId = row.videos?.course_id ?? null;
  if (courseId !== null) return "playlists";
  const hasPriorityTab = visible.some((a) => a.is_priority);
  if (row.is_priority && hasPriorityTab) return "priority";
  return "standalone";
}

function statusChipParts(row: StudentAssignmentRow | null): string | null {
  if (!row) return null;
  const complete = isAssignmentEffectivelyComplete(row);
  if (complete) return "다시 보기 · 완료한 강";
  const parts: string[] = [];
  if (row.is_priority) parts.push("우선 학습");
  if (row.is_weekly_assignment) parts.push("이번 주 과제");
  return parts.length > 0 ? parts.join(" · ") : null;
}

function LectureList({
  rows,
  currentAssignmentId,
}: {
  rows: readonly StudentAssignmentRow[];
  currentAssignmentId: string;
}) {
  return (
    <ol className="w-list">
      {rows.map((row, index) => {
        const v = row.videos;
        if (!v) return null;
        const isNow = row.id === currentAssignmentId;
        const rowComplete = isAssignmentEffectivelyComplete(row);
        const rowProgress = row.progress_percent ?? 0;
        const liClass = rowComplete ? "done" : isNow ? "now" : "";
        const n = String(index + 1).padStart(2, "0");
        return (
          <li key={row.id} className={liClass}>
            <Link href={`/watch/${encodeURIComponent(row.id)}`}>
              <span className="n">{n}</span>
              {isNow ? (
                <b style={{ wordBreak: "keep-all" }}>{v.title}</b>
              ) : (
                <span style={{ wordBreak: "keep-all" }}>{v.title}</span>
              )}
              {rowComplete ? (
                <span className="chip ok dot">완료</span>
              ) : isNow ? (
                <span className="chip accent dot">보는 중 {Math.floor(rowProgress)}%</span>
              ) : (
                <span className="d tabular-nums">
                  {v.duration_sec ? formatPlaybackClock(v.duration_sec) : ""}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export default function WatchPageBody({
  currentAssignmentId,
  videoTitle,
  durationSec,
  progressPercent,
  preventSkip,
  currentListRow,
  visibleAssignments,
  sequenceRows,
  nextAssignment,
}: {
  currentAssignmentId: string;
  videoTitle: string;
  durationSec: number | null | undefined;
  progressPercent: number;
  preventSkip: boolean;
  currentListRow: StudentAssignmentRow | null;
  visibleAssignments: readonly StudentAssignmentRow[];
  sequenceRows: readonly StudentAssignmentRow[];
  nextAssignment: StudentAssignmentRow | null;
}) {
  const isComplete = (a: StudentAssignmentRow) => isAssignmentEffectivelyComplete(a);

  const priorityRows = useMemo(
    () => sortWatchLectureRows(visibleAssignments.filter((a) => a.is_priority && a.videos)),
    [visibleAssignments]
  );

  const standaloneRows = useMemo(
    () =>
      sortWatchLectureRows(
        visibleAssignments.filter((a) => {
          const cid = a.videos?.course_id ?? null;
          return cid === null && a.videos;
        })
      ),
    [visibleAssignments]
  );

  const allPlaylistCardsForUi = useMemo(
    () => buildPlaylistCards([...visibleAssignments], isComplete),
    [visibleAssignments]
  );

  const playlistCards = useMemo(() => {
    return sortStudentPlaylistCards(
      allPlaylistCardsForUi.filter((c) => c.id !== STANDALONE_PLAYLIST_ID),
      "date-desc" as ListSortOption
    );
  }, [allPlaylistCardsForUi]);

  const playlistCoverColors = useMemo(
    () => buildPlaylistCoverColorMap(allPlaylistCardsForUi),
    [allPlaylistCardsForUi]
  );

  const showPriorityTab = priorityRows.length > 0;
  const showStandaloneTab = standaloneRows.length > 0;
  const showPlaylistsTab = playlistCards.length > 0;

  const [panel, setPanel] = useState<WatchListPanel>("standalone");
  const [expandedPlaylistIds, setExpandedPlaylistIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!currentListRow) return;
    setPanel(resolveInitialPanel(currentListRow, visibleAssignments));
    const plId = getPlaylistIdForAssignment(currentListRow);
    if (plId !== STANDALONE_PLAYLIST_ID) {
      setExpandedPlaylistIds(new Set([plId]));
    } else {
      setExpandedPlaylistIds(new Set());
    }
  }, [currentAssignmentId, currentListRow, visibleAssignments]);

  const togglePlaylist = (id: string) => {
    setExpandedPlaylistIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const statusChip = statusChipParts(currentListRow);
  const durationLabel =
    durationSec != null && durationSec > 0
      ? formatPlaybackClock(durationSec)
      : durationSec != null
        ? formatVideoDurationMinutes(durationSec)
        : null;
  const titleMeta = [durationLabel, formatWatchProgressLabel(progressPercent)].filter(Boolean).join(" · ");

  const currentIndex = sequenceRows.findIndex((a) => a.id === currentAssignmentId);
  const positionLabel = formatWatchSequencePositionLabel(currentIndex, sequenceRows.length);

  const currentPlaylistId = currentListRow ? getPlaylistIdForAssignment(currentListRow) : null;
  const inPlaylistScope = currentPlaylistId != null && currentPlaylistId !== STANDALONE_PLAYLIST_ID;

  const nextVideo = nextAssignment?.videos ?? null;
  const nextPlaylistId = nextAssignment ? getPlaylistIdForAssignment(nextAssignment) : STANDALONE_PLAYLIST_ID;
  const nextCoverClass = getPlaylistCoverColorClass(playlistCoverColors, nextPlaylistId);

  const listSectionTitle = (() => {
    if (panel === "priority") return "우선 시청";
    if (panel === "standalone") return "개별 영상";
    return "전체 재생목록";
  })();

  return (
    <div className="watch-body watch-body-cream">
      <div className="w-title">
        {statusChip ? <span className="chip accent dot">{statusChip}</span> : null}
        <h3 style={{ wordBreak: "keep-all" }}>{videoTitle}</h3>
        <p>{titleMeta}</p>
      </div>

      {preventSkip ? (
        <div className="skip-note" role="note">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path
              d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>
            처음 보는 영상은 앞으로 건너뛸 수 없어요. 이미 본 곳까지는 자유롭게 옮길 수 있고, 끝까지 보면 완료로
            바뀌어요.
          </span>
        </div>
      ) : null}

      {nextAssignment && nextVideo ? (
        <Link href={`/watch/${encodeURIComponent(nextAssignment.id)}`} className="panel lift w-next">
          <StudentCover colorClass={nextCoverClass} titlePlacement="hidden" className="stu-cover-tiny w-next-cover" />
          <div className="w-next-text">
            <small>다음 강</small>
            <b style={{ wordBreak: "keep-all" }}>{nextVideo.title}</b>
            {nextVideo.duration_sec ? (
              <span className="sub tabular-nums">{formatPlaybackClock(nextVideo.duration_sec)}</span>
            ) : null}
          </div>
        </Link>
      ) : null}

      <div className="watch-list-panel">
        {(showPriorityTab || showStandaloneTab || showPlaylistsTab) && (
          <div className="seg watch-list-seg" role="tablist" aria-label="강의 목록 종류">
            {showPriorityTab ? (
              <button
                type="button"
                role="tab"
                aria-selected={panel === "priority"}
                aria-pressed={panel === "priority"}
                onClick={() => setPanel("priority")}
              >
                우선 시청
              </button>
            ) : null}
            {showStandaloneTab ? (
              <button
                type="button"
                role="tab"
                aria-selected={panel === "standalone"}
                aria-pressed={panel === "standalone"}
                onClick={() => setPanel("standalone")}
              >
                개별 영상
              </button>
            ) : null}
            {showPlaylistsTab ? (
              <button
                type="button"
                role="tab"
                aria-selected={panel === "playlists"}
                aria-pressed={panel === "playlists"}
                onClick={() => setPanel("playlists")}
              >
                전체 재생목록
              </button>
            ) : null}
          </div>
        )}

        <div className="sec-h">
          <h4>{listSectionTitle}</h4>
          {panel !== "playlists" && positionLabel && !inPlaylistScope ? (
            <span className="text-xs font-bold tabular-nums text-[var(--muted)]">{positionLabel}</span>
          ) : null}
        </div>

        {panel === "priority" ? (
          <LectureList rows={priorityRows} currentAssignmentId={currentAssignmentId} />
        ) : null}

        {panel === "standalone" ? (
          <LectureList rows={standaloneRows} currentAssignmentId={currentAssignmentId} />
        ) : null}

        {panel === "playlists" ? (
          <div className="watch-playlist-groups">
            {playlistCards.map((pl) => {
              const rows = sortWatchLectureRows(
                visibleAssignments.filter(
                  (a) => getPlaylistIdForAssignment(a) === pl.id && a.videos
                )
              );
              if (rows.length === 0) return null;
              const expanded = expandedPlaylistIds.has(pl.id);
              const isCurrentPlaylist = pl.id === currentPlaylistId;
              const plPosition = isCurrentPlaylist && expanded ? positionLabel : null;
              return (
                <WatchPlaylistGroup
                  key={pl.id}
                  title={pl.title}
                  expanded={expanded}
                  isCurrent={isCurrentPlaylist}
                  positionLabel={plPosition}
                  onToggle={() => togglePlaylist(pl.id)}
                >
                  <LectureList rows={rows} currentAssignmentId={currentAssignmentId} />
                </WatchPlaylistGroup>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function WatchPlaylistGroup({
  title,
  expanded,
  isCurrent,
  positionLabel,
  onToggle,
  children,
}: {
  title: string;
  expanded: boolean;
  isCurrent: boolean;
  positionLabel: string | null;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={`watch-pl-group panel${isCurrent ? " watch-pl-group--now" : ""}`}
    >
      <button
        type="button"
        className="watch-pl-group-head"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className="watch-pl-group-title" style={{ wordBreak: "keep-all" }}>
          {title}
        </span>
        {isCurrent ? <span className="chip accent dot shrink-0">보는 중</span> : null}
        {positionLabel ? (
          <span className="text-xs font-bold tabular-nums text-[var(--muted)] shrink-0">
            {positionLabel}
          </span>
        ) : null}
        <span className="watch-pl-chevron" aria-hidden>
          {expanded ? "▾" : "▸"}
        </span>
      </button>
      {expanded ? <div className="watch-pl-group-body">{children}</div> : null}
    </div>
  );
}