import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { MeetingWorkspace } from "@/components/MeetingWorkspace";
import { can } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { isValidId } from "@/lib/ids";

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

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    if (access.status === 401) {
      redirect("/login");
    }
    notFound();
  }

  const series = access.series;
  const role = access.role;
  const meeting = series.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-mocha/30 pb-6">
        <Breadcrumbs
          items={[
            { label: "Series", href: "/" },
            { label: series.name, href: `/series/${series.id}` },
            { label: meeting.title },
          ]}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold text-cocoa">{meeting.title}</h1>
          <span className="font-mono text-sm text-cocoa/80">{meeting.date}</span>
        </div>
      </div>

      <MeetingWorkspace
        seriesId={series.id}
        meetingId={meeting.id}
        initialLines={meeting.transcriptLines}
        initialItems={meeting.items}
        initialStatus={meeting.status}
        initialUpdatedAt={meeting.updatedAt}
        canSaveTranscript={can(role, "save_transcript")}
        canExtract={can(role, "extract")}
      />
    </div>
  );
}

export default function MeetingPage(context: {
  params: Promise<{ seriesId: string; meetingId: string }>;
}) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <p className="text-[15px] text-cocoa/80">Loading meeting…</p>
        }
      >
        <MeetingDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
