"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PrefetchLink from "@/components/PrefetchLink";
import { getWarmUpForHref } from "@/lib/pageWarmup";
import { useAuth, useAuthProfile } from "@/lib/auth/useAuth";

export type StaffNavItem = {
  href: string;
  label: string;
  /** 휴대폰 하단 탭 짧은 이름 */
  tabLabel: string;
};

const MOBILE_PRIMARY_MAX = 5;

function isNavActive(pathname: string, href: string): boolean {
  const root = href === "/admin" || href === "/teacher";
  if (root) return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function staffInitial(name: string | null | undefined, fallback: string): string {
  const t = (name ?? fallback).trim();
  return t ? t.charAt(0) : "?";
}

function TabIcon({ kind }: { kind: "home" | "video" | "class" | "assign" | "settings" | "more" }) {
  const d: Record<typeof kind, string> = {
    home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z",
    video: "M4 6.5h16v11H4zM10 9.5l6 3.5-6 3.5V9.5Z",
    class: "M5 19V9.5l7-4.5 7 4.5V19H5Zm2-2h10",
    assign: "M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9h-6V5H9Z",
    settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8.2-3.5-.9-.2a6.8 6.8 0 0 0-.5-1.2l.5-.8-.9-1.6-.9.5a7 7 0 0 0-1.2-.7l-.2-.9h-1.8l-.2.9c-.4.2-.8.4-1.2.7l-.9-.5-.9 1.6.5.8c-.2.4-.4.8-.5 1.2l-.9.2v1.8l.9.2c.1.4.3.8.5 1.2l-.5.8.9 1.6.9-.5c.4.3.8.5 1.2.7l.2.9h1.8l.2-.9c.4-.2.8-.4 1.2-.7l.9.5.9-1.6-.5-.8c.2-.4.4-.8.5-1.2l.9-.2v-1.8Z",
    more: "M6 12h.01M12 12h.01M18 12h.01",
  };
  return (
    <svg className="tab-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      {kind === "more" ? (
        <>
          <circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="18" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </>
      ) : (
        <path d={d[kind]} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function iconForHref(href: string): "home" | "video" | "class" | "assign" | "settings" {
  if (href.endsWith("/videos")) return "video";
  if (href.endsWith("/classes")) return "class";
  if (href.endsWith("/assign")) return "assign";
  if (href.endsWith("/settings")) return "settings";
  return "home";
}

type StaffShellProps = {
  roleLabel: string;
  roleSubtitle: string;
  nav: StaffNavItem[];
  children: React.ReactNode;
};

export default function StaffShell({ roleLabel, roleSubtitle, nav, children }: StaffShellProps) {
  const pathname = usePathname() ?? "";
  const profile = useAuthProfile();
  const { signOut } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const { tabItems, overflowItems } = useMemo(() => {
    if (nav.length <= MOBILE_PRIMARY_MAX) {
      return { tabItems: nav, overflowItems: [] as StaffNavItem[] };
    }
    return {
      tabItems: nav.slice(0, MOBILE_PRIMARY_MAX - 1),
      overflowItems: nav.slice(MOBILE_PRIMARY_MAX - 1),
    };
  }, [nav]);

  const showMobileMoreTab = overflowItems.length > 0;
  const overflowActive = overflowItems.some((item) => isNavActive(pathname, item.href));

  /** 긴 이메일 대신 역할·이름만 표시 */
  const accountLabel = (() => {
    const name = profile.full_name?.trim();
    if (name && !name.includes("@")) return name;
    return roleLabel === "관리자" ? "관리자" : "강사";
  })();
  const homeHref = nav[0]?.href ?? "/";

  if (!mounted) return null;

  return (
    <div className="staff-app-shell">
      <div className="app staff-app">
        <header className="side staff-side">
          <div className="side-brand">
            <Link href={homeHref} title="영어는 김현정 영어전문학원">
              <Image
                src="/logo.png"
                alt="영어는 김현정 영어전문학원"
                width={160}
                height={20}
                className="logo-img"
                priority
              />
            </Link>
            <small>
              온라인 학습관 · {roleSubtitle}
            </small>
          </div>
          <nav className="side-nav" aria-label={`${roleLabel} 메뉴`}>
            {nav.map(({ href, label }) => (
              <PrefetchLink
                key={href}
                href={href}
                warmUp={getWarmUpForHref(href)}
                className={isNavActive(pathname, href) ? "on" : undefined}
                aria-current={isNavActive(pathname, href) ? "page" : undefined}
              >
                {label}
              </PrefetchLink>
            ))}
          </nav>
          <div className="side-user">
            <span className="av" aria-hidden>
              {staffInitial(accountLabel, roleLabel)}
            </span>
            <span className="staff-user-name">{accountLabel}</span>
            <Link href="/student" className="staff-student-link">
              학생 화면
            </Link>
            <button type="button" className="logout" onClick={() => signOut()}>
              로그아웃
            </button>
          </div>
        </header>

        <div className="staff-mobile-head">
          <div className="min-w-0">
            <Link href={homeHref}>
              <Image
                src="/logo.png"
                alt="영어는 김현정 영어전문학원"
                width={160}
                height={19}
                className="logo-img"
              />
            </Link>
            <small>{roleSubtitle}</small>
          </div>
          <button
            type="button"
            className="staff-more-btn"
            aria-label="계정 메뉴"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
          >
            <TabIcon kind="more" />
          </button>
        </div>

        <main className="main staff-main">
          <div className="staff-main-inner">{children}</div>
        </main>

        <div className="staff-tabbar-slot">
          <nav
            className={`tabbar staff-tabbar${tabItems.length + (showMobileMoreTab ? 1 : 0) >= 5 ? " five" : ""}`}
            aria-label={`${roleLabel} 하단 메뉴`}
          >
            <div id="staff-tabbar-selbar-root" className="staff-tabbar-selbar-root" />
            {tabItems.map((item) => {
              const on = isNavActive(pathname, item.href);
              return (
                <PrefetchLink
                  key={item.href}
                  href={item.href}
                  warmUp={getWarmUpForHref(item.href)}
                  className={on ? "on" : undefined}
                  aria-current={on ? "page" : undefined}
                >
                  <TabIcon kind={iconForHref(item.href)} />
                  <span>{item.tabLabel}</span>
                </PrefetchLink>
              );
            })}
            {showMobileMoreTab && (
              <button
                type="button"
                className={`staff-tab-more${overflowActive ? " on" : ""}`}
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen(true)}
              >
                <TabIcon kind="more" />
                <span>더보기</span>
              </button>
            )}
          </nav>
        </div>
      </div>

      <div
        className="staff-more-panel"
        hidden={!moreOpen}
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) setMoreOpen(false);
        }}
      >
        <div className="staff-more-sheet" role="dialog" aria-label="추가 메뉴">
          <p className="who">{accountLabel}</p>
          <Link href="/student">학생 화면</Link>
          {overflowItems.map((item) => (
            <PrefetchLink
              key={item.href}
              href={item.href}
              warmUp={getWarmUpForHref(item.href)}
              className={isNavActive(pathname, item.href) ? "on" : undefined}
              onClick={() => setMoreOpen(false)}
            >
              {item.label}
            </PrefetchLink>
          ))}
          <button type="button" className="staff-more-link" onClick={() => signOut()}>
            로그아웃
          </button>
          <button type="button" className="staff-more-link" onClick={() => setMoreOpen(false)}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}