import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgendaList } from "@/components/AgendaList";
import { buildAgenda } from "@/lib/carry";
import { isValidId } from "@/lib/ids";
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
      <p role="alert" className="text-sm text-[#B91C1C]">
        Could not load agenda. Please try again.
      </p>
    );
  }

  const series = result.value;
  const entries = buildAgenda(series);

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-[#967060]/40 pb-6">
        <Link
          href={`/series/${series.id}`}
          className="inline-block text-sm font-medium text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
        >
          ← {series.name}
        </Link>
        <h1 className="text-2xl font-semibold text-[#4A3028]">
          Carried agenda
        </h1>
      </header>

      <AgendaList seriesId={series.id} initialEntries={entries} />
    </div>
  );
}

export default function AgendaPage(context: {
  params: Promise<{ seriesId: string }>;
}) {
  return (
    <main className="mx-auto max-w-[960px] px-6 py-10">
      <Suspense
        fallback={<p className="text-[15px] text-[#967060]">Loading agenda…</p>}
      >
        <AgendaDetail paramsPromise={context.params} />
      </Suspense>
    </main>
  );
}
