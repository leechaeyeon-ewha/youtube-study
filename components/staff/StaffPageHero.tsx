"use client";

export type StaffPageHeroProps = {
  /** null/undefined면 요약 줄·데스크톱 eyebrow 미표시 */
  summary?: string | null;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
};

export default function StaffPageHero({
  summary,
  title,
  actionLabel,
  onAction,
}: StaffPageHeroProps) {
  const showAction = Boolean(actionLabel && onAction);
  const summaryText = summary?.trim() ? summary : null;

  return (
    <header className="staff-tab-hero">
      <div className="staff-tab-hero-mobile">
        {summaryText ? <small className="staff-tab-hero-small">{summaryText}</small> : null}
        <div className="staff-tab-hero-mobile-row">
          <h1 className="staff-tab-hero-title">{title}</h1>
          {showAction ? (
            <button type="button" className="staff-tab-hero-act" onClick={onAction}>
              {actionLabel}
            </button>
          ) : null}
        </div>
      </div>
      <div className="staff-tab-hero-desktop">
        <div className="staff-tab-hero-desktop-text min-w-0">
          {summaryText ? <p className="staff-eyebrow-pill">{summaryText}</p> : null}
          <h1 className="staff-main-head">{title}</h1>
        </div>
        {showAction ? (
          <button type="button" className="btn primary shrink-0" onClick={onAction}>
            {actionLabel}
          </button>
        ) : null}
      </div>
    </header>
  );
}