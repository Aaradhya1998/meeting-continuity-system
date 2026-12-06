import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { TeamMembersPanel } from "@/components/TeamMembersPanel";
import { requireTeamAccess } from "@/lib/auth";
import { isValidId } from "@/lib/ids";

async function TeamDetail({
  paramsPromise,
}: {
  paramsPromise: Promise<{ teamId: string }>;
}) {
  await connection();
  const { teamId } = await paramsPromise;
  if (!isValidId(teamId)) {
    notFound();
  }

  const access = await requireTeamAccess(teamId, false);
  if (!access.ok) {
    if (access.status === 401) {
      redirect("/login");
    }
    notFound();
  }

  const team = access.team;
  const isOrganizer = access.role === "organizer";

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-mocha/30 pb-6">
        <Breadcrumbs
          items={[
            { label: "Series", href: "/" },
            { label: "Teams" },
            { label: team.name },
          ]}
        />
        <h1 className="text-2xl font-semibold text-cocoa">{team.name}</h1>
      </div>

      <TeamMembersPanel
        teamId={team.id}
        initialMembers={team.members}
        isOrganizer={isOrganizer}
      />
    </div>
  );
}

export default function TeamPage(context: {
  params: Promise<{ teamId: string }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 sm:px-6">
      <Suspense
        fallback={<p className="text-[15px] text-cocoa/80">Loading team…</p>}
      >
        <TeamDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
