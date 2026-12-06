import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/Button";
import { getSessionEmail } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meeting Continuity Engine",
  description:
    "Connect recurring meetings with source-linked minutes, carried agendas, and pre-meeting briefs.",
};

async function HeaderAuthControl() {
  await connection();
  const email = await getSessionEmail();
  if (!email) {
    return null;
  }

  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost" className="px-2.5 py-1 text-sm">
        Sign out
      </Button>
    </form>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-cloud text-cocoa flex flex-col">
        <header className="border-b border-mocha/30 bg-surface">
          <div className="mx-auto flex max-w-[960px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="text-base font-semibold tracking-tight text-cocoa hover:text-denim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Meeting Continuity Engine
            </Link>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs font-medium text-mocha sm:inline">
                Source-linked meeting continuity
              </span>
              <Suspense fallback={null}>
                <HeaderAuthControl />
              </Suspense>
            </div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
