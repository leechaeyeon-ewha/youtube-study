import type { ReactNode } from "react";

/** 재생목록 · 내 기록 · 내 정보 공통 풀폭 레이아웃 */
export default function StudentTabScreen({
  hero,
  children,
}: {
  hero: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="stu-tab-screen">
      <header className="stu-tab-hero">{hero}</header>
      <div className="stu-tab-body">{children}</div>
    </div>
  );
}