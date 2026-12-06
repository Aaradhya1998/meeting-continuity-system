import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Button } from "@/components/Button";
import { BRIEF_FLAG_LABELS, buildBrief } from "@/lib/brief";
import { isValidId } from "@/lib/ids";
import { getSeries } from "@/lib/store";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function formatLines(lines: number[]): string {
  const sorted = [...lines].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return first === last ? `L${first}` : `L${first}–${last}`;
}

async function BriefDetail({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ seriesId: string }>;
  searchParamsPromise: Promise<{ asOf?: string | string[] }>;
}) {
  await connection();
  const { seriesId } = await paramsPromise;
  const { asOf: rawAsOf } = await searchParamsPromise;
  if (!isValidId(seriesId)) {
    notFound();
  }

  const asOfOverride =
    typeof rawAsOf === "string" && DATE_REGEX.test(rawAsOf)
      ? rawAsOf
      : undefined;

  const result = await getSeries(seriesId);
  if (!result.ok) {
    if (result.error.code === "NOT_FOUND" || result.error.code === "INVALID_ID") {
      notFound();
    }
    return (
      <p role="alert" className="text-sm text-overdue">
        Could not load brief. Please try again.
      </p>
    );
  }

  const series = result.value;
  const brief = buildBrief(series, asOfOverride);

  return (
    <div className="space-y-8">
      <div className="space-y-4 border-b border-mocha/30 pb-6">
        <Breadcrumbs
          items={[
            { label: "Series", href: "/" },
            { label: series.name, href: `/series/${series.id}` },
            { label: "Pre-meeting brief" },
          ]}
        />
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-cocoa">
            Pre-meeting brief
          </h1>
          <p className="text-sm text-cocoa/80">
            {brief.asOfDate
              ? asOfOverride
                ? `As of ${brief.asOfDate} (set by you)`
                : `As of ${brief.asOfDate} (latest meeting)`
              : "No meetings yet."}
          </p>
        </div>

        <form
          method="GET"
          action={`/series/${series.id}/brief`}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-mocha/40 bg-surface p-4"
        >
          <div>
            <label
              htmlFor="as-of-date"
              className="block text-xs font-medium text-cocoa"
            >
              As-of date
            </label>
            <input
              id="as-of-date"
              name="asOf"
              type="date"
              required
              defaultValue={brief.asOfDate ?? ""}
              className="mt-1 rounded-md border border-mocha bg-surface px-3 py-1.5 text-sm text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            />
          </div>
          <Button type="submit" variant="secondary">
            Update
          </Button>
          {asOfOverride && (
            <Link
              href={`/series/${series.id}/brief`}
              className="inline-block py-2 text-sm font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Use latest meeting
            </Link>
          )}
        </form>
      </div>

      <section aria-labelledby="recent-decisions-heading" className="space-y-3">
        <h2
          id="recent-decisions-heading"
          className="text-lg font-semibold text-cocoa"
        >
          Recent decisions
        </h2>
        {brief.recentDecisions.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
            No recent decisions.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {brief.recentDecisions.map((decision) => (
              <li
                key={decision.id}
                className="space-y-2 rounded-lg border border-mocha/40 bg-surface p-4"
              >
                <span className="block text-xs font-semibold uppercase tracking-wide text-denim">
                  Decision
                </span>
                <p className="text-[15px] text-cocoa">{decision.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                  <span className="font-mono">{decision.meetingDate}</span>
                  <Link
                    href={`/series/${series.id}/meetings/${decision.meetingId}`}
                    className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    From: {decision.meetingTitle}
                  </Link>
                  {decision.sourceLines.length > 0 && (
                    <span className="font-mono">
                      Source {formatLines(decision.sourceLines)}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="open-actions-heading" className="space-y-3">
        <h2
          id="open-actions-heading"
          className="text-lg font-semibold text-cocoa"
        >
          Open actions
        </h2>
        {brief.openActions.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
            No open actions.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {brief.openActions.map((action) => (
              <li
                key={action.id}
                className="space-y-2 rounded-lg border border-mocha/40 bg-surface p-4"
              >
                <span className="block text-xs font-semibold uppercase tracking-wide text-mocha">
                  Action
                </span>
                <p className="text-[15px] text-cocoa">{action.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                  <span className="text-cocoa">
                    {action.owner ? `Owner: ${action.owner}` : "No owner"}
                  </span>
                  {action.dueDate && (
                    <span className="font-mono">Due: {action.dueDate}</span>
                  )}
                  <span>
                    Age: {action.ageDays}{" "}
                    {action.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${action.meetingId}`}
                    className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    From: {action.meetingTitle}
                  </Link>
                  {action.flags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded border border-mocha px-2 py-0.5 text-cocoa"
                    >
                      {BRIEF_FLAG_LABELS[flag]}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="overdue-heading" className="space-y-3">
        <h2 id="overdue-heading" className="text-lg font-semibold text-cocoa">
          Overdue
        </h2>
        {brief.overdue.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
            Nothing overdue.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {brief.overdue.map((item) => (
              <li
                key={item.id}
                className="space-y-2 rounded-lg border border-mocha/40 bg-surface p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-mocha">
                    Action
                  </span>
                  <span className="text-xs font-semibold text-overdue">
                    Overdue
                  </span>
                </div>
                <p className="text-[15px] text-cocoa">{item.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                  <span className="text-cocoa">
                    {item.owner ? `Owner: ${item.owner}` : "No owner"}
                  </span>
                  {item.dueDate && (
                    <span className="font-mono">Due: {item.dueDate}</span>
                  )}
                  <span>
                    Age: {item.ageDays} {item.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${item.meetingId}`}
                    className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    From: {item.meetingTitle}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="flags-resolve-heading" className="space-y-3">
        <h2
          id="flags-resolve-heading"
          className="text-lg font-semibold text-cocoa"
        >
          Flags to resolve
        </h2>
        {brief.flagsToResolve.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
            Nothing to resolve.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {brief.flagsToResolve.map((entry) => (
              <li
                key={entry.id}
                className="space-y-2 rounded-lg border border-mocha/40 bg-surface p-4"
              >
                <span className="block text-xs font-semibold uppercase tracking-wide text-mocha">
                  {entry.type === "action" ? "Action" : "Deferred"}
                </span>
                <p className="text-[15px] text-cocoa">{entry.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                  <span className="text-cocoa">
                    {entry.owner ? `Owner: ${entry.owner}` : "No owner"}
                  </span>
                  {entry.dueDate && (
                    <span className="font-mono">Due: {entry.dueDate}</span>
                  )}
                  <span>
                    Age: {entry.ageDays} {entry.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${entry.meetingId}`}
                    className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    From: {entry.meetingTitle}
                  </Link>
                  {entry.flagLabels.map((label) => (
                    <span
                      key={label}
                      className="rounded border border-mocha px-2 py-0.5 text-cocoa"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function BriefPage(context: {
  params: Promise<{ seriesId: string }>;
  searchParams: Promise<{ asOf?: string | string[] }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 sm:px-6">
      <Suspense
        fallback={<p className="text-[15px] text-cocoa/80">Loading brief…</p>}
      >
        <BriefDetail
          paramsPromise={context.params}
          searchParamsPromise={context.searchParams}
        />
      </Suspense>
    </main>
  );
}
