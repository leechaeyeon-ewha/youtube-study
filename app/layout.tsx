import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PwaServiceWorkerRegister from "@/components/PwaServiceWorkerRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "영어는 김현정 영어전문학원 | 온라인 학습관",
  description: "영어는 김현정 영어전문학원 온라인 학습 관리",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "김현정 영어",
  },
};

export const viewport: Viewport = {
  themeColor: "#2f54eb",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="preconnect" href="https://www.google.com" />
        <link rel="preconnect" href="https://i.ytimg.com" crossOrigin="anonymous" />
        {/* iOS: 앱 목록/홈 화면 아이콘 (기기별 최적 크기) */}
        <link rel="apple-touch-icon" href="/pwa-icon.png" sizes="180x180" />
        <link rel="apple-touch-icon" href="/pwa-icon.png" sizes="167x167" />
        <link rel="apple-touch-icon" href="/pwa-icon.png" sizes="152x152" />
        <link rel="apple-touch-icon" href="/pwa-icon.png" sizes="120x120" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&display=swap"
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <PwaServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
