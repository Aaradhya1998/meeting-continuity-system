import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getRequestSessionEmail, getRequestTeams } from "@/app/_request-cache";
import { CreateSeriesForm } from "@/components/CreateSeriesForm";
import { CreateTeamForm } from "@/components/CreateTeamForm";
import { describeSeriesAccess, teamRoleFor } from "@/lib/access";
import { listSeries } from "@/lib/store";

async function HomeContent() {
  await connection();
  const email = await getRequestSessionEmail();
  if (!email) {
    redirect("/login");
  }

  const [seriesResult, teamsResult] = await Promise.all([
    listSeries(),
    getRequestTeams(),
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
    <div className="space-y-8">
      <section aria-labelledby="series-list-heading" className="space-y-3">
        <h2
          id="series-list-heading"
          className="text-lg font-semibold text-cocoa"
        >
          All series
        </h2>
        {accessibleSeries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
            No series yet. Create your first one above to start tracking meetings.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {accessibleSeries.map(({ series, access }) => {
              const openItemCount = series.meetings.reduce(
                (sum, meeting) =>
                  sum +
                  meeting.items.filter(
                    (item) =>
                      (item.type === "action" || item.type === "deferred") &&
                      item.status === "open"
                  ).length,
                0
              );

              return (
                <li key={series.id}>
                  <Link
                    href={`/series/${series.id}`}
                    className={`block rounded-xl border border-mocha/40 border-t-4 ${
                      openItemCount > 0 ? "border-t-denim" : "border-t-mocha"
                    } bg-surface p-6 shadow-sm transition duration-150 ease-out hover:-translate-y-0.5 hover:border-x-denim/60 hover:border-b-denim/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-cloud motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 truncate text-lg font-semibold text-cocoa">
                        {series.name}
                      </p>
                      <span className="shrink-0 rounded-full bg-denim px-3 py-1 text-xs font-medium text-cloud">
                        Open
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-medium text-cocoa">
                        {series.meetings.length}{" "}
                        {series.meetings.length === 1 ? "meeting" : "meetings"}
                      </span>
                      <span className="rounded-full border border-mocha bg-cloud px-2.5 py-0.5 text-xs font-medium text-cocoa">
                        {openItemCount}{" "}
                        {openItemCount === 1 ? "open item" : "open items"}
                      </span>
                      {access.directRole === null &&
                        access.viaTeamNames.length > 0 && (
                          <span className="text-xs text-cocoa/80">
                            via {access.viaTeamNames[0]} team
                          </span>
                        )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="teams-heading" className="space-y-4">
        <h2 id="teams-heading" className="text-lg font-semibold text-cocoa">
          Teams
        </h2>

        <div className="rounded-xl border border-mocha/40 bg-surface p-6 shadow-sm">
          <CreateTeamForm />
        </div>

        {userTeams.length === 0 ? (
          <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
            No teams yet. Create a team above to organize shared access.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {userTeams.map((team) => (
              <li
                key={team.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-mocha/40 bg-surface p-6 shadow-sm transition duration-150 ease-out hover:border-denim/60"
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
    <div>
      <div className="w-full bg-gradient-to-b from-sky to-cloud text-cocoa">
        <div className="mx-auto max-w-5xl space-y-2 px-4 py-8 sm:px-6">
          <h1 className="text-3xl font-bold text-cocoa">Meeting series</h1>
          <p className="text-[15px] text-cocoa">
            Connect recurring meetings with source-linked minutes, carried
            agendas, and pre-meeting briefs.
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <section
          aria-labelledby="create-series-heading"
          className="flex flex-col gap-4 rounded-xl border border-mocha/40 bg-surface p-6 shadow-sm md:flex-row md:items-center"
        >
          <h2
            id="create-series-heading"
            className="shrink-0 text-lg font-semibold text-cocoa"
          >
            New series
          </h2>
          <div className="min-w-0 flex-1">
            <CreateSeriesForm />
          </div>
        </section>

        <Suspense
          fallback={
            <p className="text-[15px] text-cocoa/80">Loading series…</p>
          }
        >
          <HomeContent />
        </Suspense>
      </main>
    </div>
  );
}
