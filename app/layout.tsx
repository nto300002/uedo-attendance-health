import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "asobe出席体調管理アプリ",
  description: "通所予定と毎日の体調を記録・確認するアプリ",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased">{children}</body>
    </html>
  );
}
