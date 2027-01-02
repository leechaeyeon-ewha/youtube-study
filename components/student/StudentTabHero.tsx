import type { ReactNode } from "react";

export function StudentTabHeroTitle({ title }: { title: string }) {
  return <h1 className="stu-tab-hero-title">{title}</h1>;
}

export function StudentTabHeroLead({
  small,
  title,
}: {
  small: string;
  title: ReactNode;
}) {
  return (
    <>
      <small className="stu-tab-hero-small">{small}</small>
      <h2 className="stu-tab-hero-lead">{title}</h2>
    </>
  );
}

export function StudentTabHeroProfile({
  initial,
  name,
  subtitle,
}: {
  initial: string;
  name: string;
  subtitle?: string | null;
}) {
  return (
    <div className="stu-tab-hero-profile">
      <span className="stu-tab-hero-av" aria-hidden>
        {initial}
      </span>
      <div className="stu-tab-hero-profile-text">
        <h1 className="stu-tab-hero-title">{name}</h1>
        {subtitle ? <small className="stu-tab-hero-small">{subtitle}</small> : null}
      </div>
    </div>
  );
}