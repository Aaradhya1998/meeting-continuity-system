import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AddMeetingForm } from "@/components/AddMeetingForm";
import { buildCompleted } from "@/lib/carry";
import { isValidId } from "@/lib/ids";
import { getSeries } from "@/lib/store";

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

  const result = await getSeries(seriesId);
  if (!result.ok) {
    if (result.error.code === "NOT_FOUND" || result.error.code === "INVALID_ID") {
      notFound();
    }
    return (
      <p role="alert" className="text-sm text-[#B91C1C]">
        Could not load series. Please try again.
      </p>
    );
  }

  const series = result.value;
  const completed = buildCompleted(series);

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-[#967060]/40 pb-6">
        <Link
          href="/"
          className="inline-block text-sm font-medium text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
        >
          ← All series
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-[#4A3028]">{series.name}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/series/${series.id}/agenda`}
              className="inline-flex items-center justify-center rounded-md border border-[#967060] bg-[#F3FAFF] px-4 py-2 text-[15px] font-medium text-[#4A3028] transition duration-150 ease-out hover:-translate-y-px hover:bg-[#E5F3FF] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              Carried agenda
            </Link>
            <Link
              href={`/series/${series.id}/brief`}
              className="inline-flex items-center justify-center rounded-md border border-[#967060] bg-[#F3FAFF] px-4 py-2 text-[15px] font-medium text-[#4A3028] transition duration-150 ease-out hover:-translate-y-px hover:bg-[#E5F3FF] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              Brief
            </Link>
          </div>
        </div>
      </header>

      <section aria-labelledby="add-meeting-heading" className="space-y-3">
        <h2
          id="add-meeting-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Add meeting
        </h2>
        <AddMeetingForm seriesId={series.id} />
      </section>

      <section aria-labelledby="meetings-heading" className="space-y-3">
        <h2
          id="meetings-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Meetings
        </h2>
        {series.meetings.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-6 text-[15px] text-[#4A3028]">
            No meetings yet. Add your first meeting above.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {series.meetings.map((meeting) => (
              <li key={meeting.id}>
                <Link
                  href={`/series/${series.id}/meetings/${meeting.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 transition duration-150 ease-out hover:bg-[#A9D8FF]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
                >
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-sm text-[#967060]">
                      {meeting.date}
                    </span>
                    <span className="font-medium text-[#426B8F]">
                      {meeting.title}
                    </span>
                  </div>
                  <span className="text-sm text-[#967060]">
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
        <h2
          id="completed-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Completed
        </h2>
        {completed.length === 0 ? (
          <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-6 text-[15px] text-[#4A3028]">
            Nothing completed yet.
          </p>
        ) : (
          <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
            {completed.map((entry) => (
              <li key={entry.id} className="space-y-1.5 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-[#967060]">
                      {entry.type === "action" ? "Action" : "Deferred"}
                    </span>
                    <p className="text-[15px] text-[#967060] line-through">
                      {entry.text}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#426B8F]">
                    <span aria-hidden="true">✓</span>
                    <span>Done</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#967060]">
                  <span>{entry.owner ? `Owner: ${entry.owner}` : "No owner"}</span>
                  <Link
                    href={`/series/${series.id}/meetings/${entry.meetingId}`}
                    className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
                  >
                    From: {entry.meetingTitle}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function SeriesPage(context: {
  params: Promise<{ seriesId: string }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-6 py-10">
      <Suspense
        fallback={<p className="text-[15px] text-[#967060]">Loading series…</p>}
      >
        <SeriesDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
