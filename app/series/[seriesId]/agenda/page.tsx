import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgendaList } from "@/components/AgendaList";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { can } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { buildAgenda } from "@/lib/carry";
import { isValidId } from "@/lib/ids";
import { findSuggestedClosures, type ClosureCandidate } from "@/lib/reconcile";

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

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    if (access.status === 401) {
      redirect("/login");
    }
    notFound();
  }

  const series = access.series;
  const role = access.role;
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
      <div className="space-y-2 rounded-lg border border-mocha/40 bg-cocoa p-5 text-cloud">
        <Breadcrumbs
          items={[
            { label: "Series", href: "/" },
            { label: series.name, href: `/series/${series.id}` },
            { label: "Carried agenda" },
          ]}
          tone="dark"
        />
        <h1 className="text-2xl font-semibold text-cloud">Carried agenda</h1>
      </div>

      <AgendaList
        seriesId={series.id}
        initialEntries={entries}
        initialSeriesUpdatedAt={series.updatedAt}
        suggestedClosures={suggestedClosuresByItemId}
        canMarkDone={can(role, "mark_done")}
        canConfirmReconcile={can(role, "confirm_reconcile")}
      />
    </div>
  );
}

export default function AgendaPage(context: {
  params: Promise<{ seriesId: string }>;
}) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={<p className="text-[15px] text-cocoa/80">Loading agenda…</p>}
      >
        <AgendaDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
