import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions/auth";
import { getRequestSessionEmail, getRequestTeams } from "@/app/_request-cache";
import { ProfileMenu } from "@/components/ProfileMenu";
import { teamRoleFor } from "@/lib/access";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meeting Continuity Engine",
  description:
    "Connect recurring meetings with source-linked minutes, carried agendas, and pre-meeting briefs.",
};

async function HeaderAuthControl() {
  await connection();
  const email = await getRequestSessionEmail();
  if (!email) {
    return null;
  }

  const teamsResult = await getRequestTeams();
  if (!teamsResult.ok) {
    return null;
  }

  const teams = teamsResult.value.flatMap((team) => {
    const role = teamRoleFor(team, email);
    return role ? [{ id: team.id, name: team.name, role }] : [];
  });

  return (
    <ProfileMenu email={email} teams={teams} signOutAction={signOutAction} />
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
        <header className="border-b border-mocha/40 bg-denim text-cloud shadow-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="text-base font-semibold tracking-tight text-cloud hover:text-sky focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-denim"
            >
              Meeting Continuity Engine
            </Link>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs font-medium text-cloud/90 sm:inline">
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
