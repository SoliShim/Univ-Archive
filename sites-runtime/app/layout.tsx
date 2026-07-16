import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Soli's Archive",
  description: "수강 기록과 학습 문서를 연결한 개인 지식 아카이브",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
