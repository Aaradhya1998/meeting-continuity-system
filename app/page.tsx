import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CreateSeriesForm } from "@/components/CreateSeriesForm";
import { CreateTeamForm } from "@/components/CreateTeamForm";
import { describeSeriesAccess, teamRoleFor } from "@/lib/access";
import { getSessionEmail } from "@/lib/auth";
import { listSeries, listTeams } from "@/lib/store";

async function HomeContent() {
  await connection();
  const email = await getSessionEmail();
  if (!email) {
    redirect("/login");
  }

  const [seriesResult, teamsResult] = await Promise.all([
    listSeries(),
    listTeams(),
  ]);

  if (!seriesResult.ok || !teamsResult.ok) {
    if (!seriesResult.ok) {
      console.error(
        `[home] series_load_failed name=${seriesResult.error.code} message=${seriesResult.error.message}`
      );
    }
    if (!teamsResult.ok) {
      console.error(
        `[home] teams_load_failed name=${teamsResult.error.code} message=${teamsResult.error.message}`
      );
    }
    return (
      <p role="alert" className="text-sm text-overdue">
        Could not load workspace data. Please try again.
      </p>
    );
  }

  const allTeams = teamsResult.value;
  const accessibleSeries = seriesResult.value
    .map((series) => ({
      series,
      access: describeSeriesAccess(series, allTeams, email),
    }))
    .filter(
      (entry): entry is { series: typeof entry.series; access: NonNullable<typeof entry.access> } =>
        entry.access !== null
    );

  const userTeams = allTeams.filter(
    (team) => teamRoleFor(team, email) !== null
  );

  return (
    <div className="space-y-10">
      <section aria-labelledby="series-list-heading" className="space-y-3">
        <h2
          id="series-list-heading"
          className="text-lg font-semibold text-cocoa"
        >
          All series
        </h2>
        {accessibleSeries.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-6 text-[15px] text-cocoa">
            No series yet. Create your first one.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {accessibleSeries.map(({ series, access }) => (
              <li
                key={series.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-mocha/40 bg-surface p-5 transition duration-150 ease-out hover:border-denim/60"
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-base font-semibold text-cocoa">
                    {series.name}
                  </p>
                  <p className="text-sm text-cocoa/80">
                    {series.meetings.length}{" "}
                    {series.meetings.length === 1 ? "meeting" : "meetings"}
                    {access.directRole === null &&
                      access.viaTeamNames.length > 0 &&
                      ` · via ${access.viaTeamNames[0]} team`}
                  </p>
                </div>
                <Link
                  href={`/series/${series.id}`}
                  className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium text-denim transition duration-150 ease-out hover:bg-sky/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="teams-heading" className="space-y-4">
        <h2 id="teams-heading" className="text-lg font-semibold text-cocoa">
          Teams
        </h2>

        <div className="rounded-lg border border-mocha/40 bg-surface p-5">
          <CreateTeamForm />
        </div>

        {userTeams.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-6 text-[15px] text-cocoa">
            No teams yet.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {userTeams.map((team) => (
              <li
                key={team.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-mocha/40 bg-surface p-5 transition duration-150 ease-out hover:border-denim/60"
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-base font-semibold text-cocoa">
                    {team.name}
                  </p>
                  <p className="text-sm text-cocoa/80">
                    {team.members.length}{" "}
                    {team.members.length === 1 ? "member" : "members"}
                  </p>
                </div>
                <Link
                  href={`/teams/${team.id}`}
                  className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium text-denim transition duration-150 ease-out hover:bg-sky/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[960px] space-y-8 px-4 py-8 sm:px-6">
      <div className="space-y-2 border-b border-mocha/30 pb-6">
        <Breadcrumbs items={[{ label: "Series" }]} />
        <h1 className="text-2xl font-semibold text-cocoa">Meeting series</h1>
        <p className="text-[15px] text-cocoa">
          Connect recurring meetings with source-linked minutes, carried
          agendas, and pre-meeting briefs.
        </p>
      </div>

      <section
        aria-labelledby="create-series-heading"
        className="rounded-lg border border-mocha/40 bg-surface p-5 space-y-3"
      >
        <h2
          id="create-series-heading"
          className="text-lg font-semibold text-cocoa"
        >
          New series
        </h2>
        <CreateSeriesForm />
      </section>

      <Suspense
        fallback={
          <p className="text-[15px] text-cocoa/80">Loading series…</p>
        }
      >
        <HomeContent />
      </Suspense>
    </main>
  );
}
