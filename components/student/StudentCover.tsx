import type { CoverColorClass } from "@/lib/student/studentCover";

function PlayTriangleIcon() {
  return (
    <svg
      className="stu-cover-play-ic"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
      aria-hidden
    >
      <path d="M9 7.5v9l8-4.5-8-4.5z" />
    </svg>
  );
}

export type StudentCoverTitlePlacement = "default" | "bottom-left" | "hidden";

export default function StudentCover({
  colorClass,
  tag,
  shortTitle = "",
  showPlay = false,
  titlePlacement = "default",
  className = "",
}: {
  colorClass: CoverColorClass;
  tag?: string | null;
  shortTitle?: string;
  showPlay?: boolean;
  titlePlacement?: StudentCoverTitlePlacement;
  className?: string;
}) {
  const showTitle = titlePlacement !== "hidden" && shortTitle.length > 0;
  const titleClass =
    titlePlacement === "bottom-left" ? "stu-cover-t stu-cover-t-bottom" : "stu-cover-t";

  return (
    <div
      className={`stu-cover ${colorClass} ${showPlay ? "stu-cover-has-play" : ""} ${className}`.trim()}
    >
      {tag ? <span className="stu-cover-tag">{tag}</span> : null}
      {showTitle ? <span className={titleClass}>{shortTitle}</span> : null}
      {showPlay ? (
        <span className="stu-cover-play">
          <span>
            <PlayTriangleIcon />
          </span>
        </span>
      ) : null}
    </div>
  );
}