import type { Metadata } from "next";
import Link from "next/link";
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
      <body className="min-h-full bg-cloud text-cocoa flex flex-col">
        <header className="border-b border-mocha/30 bg-surface">
          <div className="mx-auto flex max-w-[960px] items-center justify-between px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="text-base font-semibold tracking-tight text-cocoa hover:text-denim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Meeting Continuity Engine
            </Link>
            <span className="hidden text-xs font-medium text-mocha sm:inline">
              Source-linked meeting continuity
            </span>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
