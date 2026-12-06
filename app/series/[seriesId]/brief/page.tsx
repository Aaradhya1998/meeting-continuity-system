import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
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
      <p role="alert" className="text-sm text-[#B91C1C]">
        Could not load brief. Please try again.
      </p>
    );
  }

  const series = result.value;
  const brief = buildBrief(series, asOfOverride);

  return (
    <div className="space-y-8">
      <header className="space-y-4 border-b border-[#967060]/40 pb-6">
        <div className="space-y-2">
          <Link
            href={`/series/${series.id}`}
            className="inline-block text-sm font-medium text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
          >
            ← {series.name}
          </Link>
          <h1 className="text-2xl font-semibold text-[#4A3028]">
            Pre-meeting brief
          </h1>
          <p className="text-sm text-[#967060]">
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
          className="flex flex-wrap items-end gap-3"
        >
          <div>
            <label
              htmlFor="as-of-date"
              className="block text-xs font-medium text-[#4A3028]"
            >
              As-of date
            </label>
            <input
              id="as-of-date"
              name="asOf"
              type="date"
              required
              defaultValue={brief.asOfDate ?? ""}
              className="mt-1 rounded-md border border-[#967060] bg-[#F3FAFF] px-3 py-1.5 text-sm text-[#4A3028] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
            />
          </div>
          <Button type="submit" variant="secondary">
            Update
          </Button>
          {asOfOverride && (
            <Link
              href={`/series/${series.id}/brief`}
              className="inline-block py-2 text-sm font-medium text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
            >
              Use latest meeting
            </Link>
          )}
        </form>
      </header>

      <section aria-labelledby="recent-decisions-heading" className="space-y-3">
        <h2
          id="recent-decisions-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Recent decisions
        </h2>
        {brief.recentDecisions.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-5 text-[15px] text-[#4A3028]">
            No recent decisions.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {brief.recentDecisions.map((decision) => (
              <li key={decision.id} className="space-y-2 p-4">
                <p className="text-[15px] text-[#4A3028]">{decision.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#967060]">
                  <span className="font-mono">{decision.meetingDate}</span>
                  <Link
                    href={`/series/${series.id}/meetings/${decision.meetingId}`}
                    className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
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
          className="text-lg font-semibold text-[#4A3028]"
        >
          Open actions
        </h2>
        {brief.openActions.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-5 text-[15px] text-[#4A3028]">
            No open actions.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {brief.openActions.map((action) => (
              <li key={action.id} className="space-y-2 p-4">
                <p className="text-[15px] text-[#4A3028]">{action.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-[#4A3028]">
                    {action.owner ? `Owner: ${action.owner}` : "No owner"}
                  </span>
                  {action.dueDate && (
                    <span className="font-mono text-[#967060]">
                      Due: {action.dueDate}
                    </span>
                  )}
                  <span className="text-[#967060]">
                    Age: {action.ageDays}{" "}
                    {action.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${action.meetingId}`}
                    className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
                  >
                    From: {action.meetingTitle}
                  </Link>
                  {action.flags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded border border-[#967060] px-2 py-0.5 text-[#4A3028]"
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
        <h2
          id="overdue-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Overdue
        </h2>
        {brief.overdue.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-5 text-[15px] text-[#4A3028]">
            Nothing overdue.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {brief.overdue.map((item) => (
              <li key={item.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[15px] text-[#4A3028]">{item.text}</p>
                  <span className="text-xs font-semibold text-[#B91C1C]">
                    Overdue
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-[#4A3028]">
                    {item.owner ? `Owner: ${item.owner}` : "No owner"}
                  </span>
                  {item.dueDate && (
                    <span className="font-mono text-[#967060]">
                      Due: {item.dueDate}
                    </span>
                  )}
                  <span className="text-[#967060]">
                    Age: {item.ageDays} {item.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${item.meetingId}`}
                    className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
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
          className="text-lg font-semibold text-[#4A3028]"
        >
          Flags to resolve
        </h2>
        {brief.flagsToResolve.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-5 text-[15px] text-[#4A3028]">
            Nothing to resolve.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {brief.flagsToResolve.map((entry) => (
              <li key={entry.id} className="space-y-2 p-4">
                <p className="text-[15px] text-[#4A3028]">{entry.text}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-[#4A3028]">
                    {entry.owner ? `Owner: ${entry.owner}` : "No owner"}
                  </span>
                  {entry.dueDate && (
                    <span className="font-mono text-[#967060]">
                      Due: {entry.dueDate}
                    </span>
                  )}
                  <span className="text-[#967060]">
                    Age: {entry.ageDays} {entry.ageDays === 1 ? "day" : "days"}
                  </span>
                  <Link
                    href={`/series/${series.id}/meetings/${entry.meetingId}`}
                    className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
                  >
                    From: {entry.meetingTitle}
                  </Link>
                  {entry.flagLabels.map((label) => (
                    <span
                      key={label}
                      className="rounded border border-[#967060] px-2 py-0.5 text-[#4A3028]"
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
    <main className="mx-auto max-w-[960px] px-6 py-10">
      <Suspense
        fallback={<p className="text-[15px] text-[#967060]">Loading brief…</p>}
      >
        <BriefDetail
          paramsPromise={context.params}
          searchParamsPromise={context.searchParams}
        />
      </Suspense>
    </main>
  );
}
