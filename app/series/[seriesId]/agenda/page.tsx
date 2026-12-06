import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgendaList } from "@/components/AgendaList";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildAgenda } from "@/lib/carry";
import { isValidId } from "@/lib/ids";
import { findSuggestedClosures, type ClosureCandidate } from "@/lib/reconcile";
import { getSeries } from "@/lib/store";

async function AgendaDetail({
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
      <p role="alert" className="text-sm text-overdue">
        Could not load agenda. Please try again.
      </p>
    );
  }

  const series = result.value;
  const entries = buildAgenda(series);
  const closuresResult = findSuggestedClosures(series);
  const suggestedClosuresByItemId: Record<string, ClosureCandidate> = {};
  if (closuresResult.ok) {
    for (const candidate of closuresResult.value) {
      if (!suggestedClosuresByItemId[candidate.itemId]) {
        suggestedClosuresByItemId[candidate.itemId] = candidate;
      }
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-mocha/30 pb-6">
        <Breadcrumbs
          items={[
            { label: "Series", href: "/" },
            { label: series.name, href: `/series/${series.id}` },
            { label: "Carried agenda" },
          ]}
        />
        <h1 className="text-2xl font-semibold text-cocoa">Carried agenda</h1>
      </div>

      <AgendaList
        seriesId={series.id}
        initialEntries={entries}
        suggestedClosures={suggestedClosuresByItemId}
      />
    </div>
  );
}

export default function AgendaPage(context: {
  params: Promise<{ seriesId: string }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 sm:px-6">
      <Suspense
        fallback={<p className="text-[15px] text-cocoa/80">Loading agenda…</p>}
      >
        <AgendaDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
