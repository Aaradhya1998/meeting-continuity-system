import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MeetingWorkspace } from "@/components/MeetingWorkspace";
import { isValidId } from "@/lib/ids";
import { getSeries } from "@/lib/store";

async function MeetingDetail({
  paramsPromise,
}: {
  paramsPromise: Promise<{ seriesId: string; meetingId: string }>;
}) {
  await connection();
  const { seriesId, meetingId } = await paramsPromise;
  if (!isValidId(seriesId) || !isValidId(meetingId)) {
    notFound();
  }

  const result = await getSeries(seriesId);
  if (!result.ok) {
    if (result.error.code === "NOT_FOUND" || result.error.code === "INVALID_ID") {
      notFound();
    }
    return (
      <p role="alert" className="text-sm text-[#B91C1C]">
        Could not load meeting. Please try again.
      </p>
    );
  }

  const series = result.value;
  const meeting = series.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-[#967060]/40 pb-6">
        <Link
          href={`/series/${series.id}`}
          className="inline-block text-sm font-medium text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
        >
          ← {series.name}
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold text-[#4A3028]">
            {meeting.title}
          </h1>
          <span className="font-mono text-sm text-[#967060]">
            {meeting.date}
          </span>
        </div>
      </header>

      <MeetingWorkspace
        seriesId={series.id}
        meetingId={meeting.id}
        initialLines={meeting.transcriptLines}
        initialItems={meeting.items}
        initialStatus={meeting.status}
      />
    </div>
  );
}

export default function MeetingPage(context: {
  params: Promise<{ seriesId: string; meetingId: string }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-6 py-10">
      <Suspense
        fallback={
          <p className="text-[15px] text-[#967060]">Loading meeting…</p>
        }
      >
        <MeetingDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
