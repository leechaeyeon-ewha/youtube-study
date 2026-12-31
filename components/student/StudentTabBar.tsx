"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/student", label: "홈", exact: true },
  { href: "/student/playlists", label: "재생목록", exact: false },
  { href: "/student/records", label: "내 기록", exact: false },
  { href: "/student/me", label: "내 정보", exact: false },
] as const;

function TabIcon({ kind }: { kind: "home" | "play" | "chart" | "user" }) {
  const paths: Record<string, string> = {
    home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z",
    play: "M8 5v14l11-7L8 5Z",
    chart: "M5 19V9m7 10V5m7 14v-7",
    user: "M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-7 7a7 7 0 0 1 14 0",
  };
  return (
    <svg className="tab-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d={paths[kind]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICONS = ["home", "play", "chart", "user"] as const;

function isActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function StudentTabBar() {
  const pathname = usePathname() ?? "";

  if (pathname.startsWith("/watch")) return null;

  return (
    <div className="student-tabbar-slot">
      <nav className="tabbar student-tabbar" aria-label="학생 메뉴">
        {TABS.map((tab, i) => {
          const on = isActive(pathname, tab.href, tab.exact);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={on ? "on" : undefined}
              aria-current={on ? "page" : undefined}
            >
              <TabIcon kind={ICONS[i]!} />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}