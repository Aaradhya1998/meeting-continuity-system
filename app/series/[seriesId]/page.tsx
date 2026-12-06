import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AddMeetingForm } from "@/components/AddMeetingForm";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CatchMeUp } from "@/components/CatchMeUp";
import { MembersPanel } from "@/components/MembersPanel";
import { ReconcileReview } from "@/components/ReconcileReview";
import { SeriesTeamsPanel } from "@/components/SeriesTeamsPanel";
import { can, describeSeriesAccess } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { buildCompleted } from "@/lib/carry";
import { isValidId } from "@/lib/ids";
import { findReversals, findSuggestedClosures } from "@/lib/reconcile";

async function SeriesDetail({
  paramsPromise,
}: {
  paramsPromise: Promise<{ seriesId: string }>;
}) {
  await connection();
  const { seriesId } = await paramsPromise;
  if (!isValidId(seriesId)) {
    notFound();
  }

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    if (access.status === 401) {
      redirect("/login");
    }
    notFound();
  }

  const series = access.series;
  const role = access.role;
  const teams = access.teams ?? [];
  const accessDetails = describeSeriesAccess(
    series,
    teams,
    access.email
  );
  const completed = buildCompleted(series);
  const reversalsResult = findReversals(series);
  const closuresResult = findSuggestedClosures(series);
  const reversals = reversalsResult.ok ? reversalsResult.value : [];
  const closures = closuresResult.ok ? closuresResult.value : [];

  return (
    <div>
      <div className="w-full bg-gradient-to-b from-sky to-cloud text-cocoa">
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
          <Breadcrumbs
            items={[
              { label: "Series", href: "/" },
              { label: series.name },
            ]}
            tone="sky"
          />
          <h1 className="text-3xl font-bold text-cocoa">{series.name}</h1>
          {accessDetails &&
            accessDetails.directRole === null &&
            accessDetails.viaTeamNames.length > 0 && (
              <p className="text-sm text-cocoa/90">
                Access via {accessDetails.viaTeamNames[0]} team ({role})
              </p>
            )}

          <nav
            aria-label="Series sections"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="rounded-md bg-denim px-3.5 py-1.5 text-sm font-medium text-cloud">
              Meetings
            </span>
            <Link
              href={`/series/${series.id}/agenda`}
              className="rounded-md border border-mocha/60 bg-surface px-3.5 py-1.5 text-sm font-medium text-cocoa transition duration-150 ease-out hover:-translate-y-px hover:bg-cloud active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cocoa focus-visible:ring-offset-2 focus-visible:ring-offset-sky motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              Carried agenda
            </Link>
            <Link
              href={`/series/${series.id}/brief`}
              className="rounded-md border border-mocha/60 bg-surface px-3.5 py-1.5 text-sm font-medium text-cocoa transition duration-150 ease-out hover:-translate-y-px hover:bg-cloud active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cocoa focus-visible:ring-offset-2 focus-visible:ring-offset-sky motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              Brief
            </Link>
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">

      <CatchMeUp seriesId={series.id} canUseAi={can(role, "use_ai")} />

      {can(role, "create_meeting") && (
        <section
          aria-labelledby="add-meeting-heading"
          className="rounded-xl border border-mocha/40 bg-surface p-6 space-y-3"
        >
          <h2
            id="add-meeting-heading"
            className="text-lg font-semibold text-cocoa"
          >
            Add meeting
          </h2>
          <AddMeetingForm seriesId={series.id} />
        </section>
      )}

      <ReconcileReview
        seriesId={series.id}
        initialSeriesUpdatedAt={series.updatedAt}
        reversals={reversals}
        closures={closures}
        canConfirm={can(role, "confirm_reconcile")}
      />

      <section aria-labelledby="meetings-heading" className="space-y-3">
        <h2 id="meetings-heading" className="text-lg font-semibold text-cocoa">
          Meetings
        </h2>
        {series.meetings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
            No meetings yet. Add your first meeting above to paste a transcript.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {series.meetings.map((meeting) => (
              <li key={meeting.id}>
                <Link
                  href={`/series/${series.id}/meetings/${meeting.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mocha/40 bg-surface px-5 py-4 transition duration-150 ease-out hover:border-denim/60 hover:bg-sky/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-cloud"
                >
                  <div className="flex min-w-0 flex-wrap items-baseline gap-3">
                    <span className="font-mono text-sm text-cocoa/80">
                      {meeting.date}
                    </span>
                    <span className="font-medium text-denim">
                      {meeting.title}
                    </span>
                  </div>
                  <span className="text-sm text-cocoa/80">
                    {meeting.transcriptLines.length}{" "}
                    {meeting.transcriptLines.length === 1 ? "line" : "lines"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="completed-heading" className="space-y-3">
        <h2 id="completed-heading" className="text-lg font-semibold text-cocoa">
          Completed
        </h2>
        {completed.length === 0 ? (
          <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
            Nothing completed yet. Open actions marked done will appear here.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {completed.map((entry) => (
              <li
                key={entry.id}
                className="space-y-2 rounded-lg border border-mocha/40 bg-surface px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-cocoa/80">
                      {entry.type === "action" ? "Action" : "Deferred"}
                    </span>
                    <p className="text-[15px] text-cocoa/70 line-through">
                      {entry.text}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-denim">
                    <span aria-hidden="true">✓</span>
                    <span>Done</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                  <span>{entry.owner ? `Owner: ${entry.owner}` : "No owner"}</span>
                  <Link
                    href={`/series/${series.id}/meetings/${entry.meetingId}`}
                    className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    From: {entry.meetingTitle}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {can(role, "manage_members") && (
        <MembersPanel
          seriesId={series.id}
          initialMembers={series.members ?? []}
        />
      )}

      <SeriesTeamsPanel
        seriesId={series.id}
        initialLinks={series.teamLinks ?? []}
        availableTeams={teams.map((t) => ({ id: t.id, name: t.name }))}
        canLink={can(role, "link_team")}
      />
      </div>
    </div>
  );
}

export default function SeriesPage(context: {
  params: Promise<{ seriesId: string }>;
}) {
  return (
    <main>
      <Suspense
        fallback={
          <p className="mx-auto max-w-5xl px-4 py-8 text-[15px] text-cocoa/80 sm:px-6">
            Loading series…
          </p>
        }
      >
        <SeriesDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
