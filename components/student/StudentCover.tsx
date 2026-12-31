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

export default function StudentCover({
  colorClass,
  tag,
  shortTitle,
  showPlay = false,
  className = "",
}: {
  colorClass: CoverColorClass;
  tag?: string | null;
  shortTitle: string;
  showPlay?: boolean;
  className?: string;
}) {
  return (
    <div className={`stu-cover ${colorClass} ${className}`.trim()}>
      {tag ? <span className="stu-cover-tag">{tag}</span> : null}
      <span className="stu-cover-t">{shortTitle}</span>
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