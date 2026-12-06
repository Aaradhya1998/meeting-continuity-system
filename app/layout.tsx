import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meeting Continuity Engine",
  description:
    "Connect recurring meetings with source-linked minutes, carried agendas, and pre-meeting briefs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F3FAFF] text-[#4A3028]">{children}</body>
    </html>
  );
}
