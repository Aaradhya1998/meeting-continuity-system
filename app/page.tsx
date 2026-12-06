import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateSeriesForm } from "@/components/CreateSeriesForm";
import { listSeries } from "@/lib/store";

async function SeriesList() {
  await connection();
  const result = await listSeries();

  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-[#B91C1C]">
        Could not load series. Please try again.
      </p>
    );
  }

  const seriesList = result.value;

  if (seriesList.length === 0) {
    return (
      <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-6 text-[15px] text-[#4A3028]">
        No series yet. Create your first one.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
      {seriesList.map((series) => (
        <li key={series.id}>
          <Link
            href={`/series/${series.id}`}
            className="flex items-center justify-between px-5 py-4 transition duration-150 ease-out hover:bg-[#A9D8FF]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
          >
            <span className="font-medium text-[#426B8F]">{series.name}</span>
            <span className="text-sm text-[#967060]">
              {series.meetings.length}{" "}
              {series.meetings.length === 1 ? "meeting" : "meetings"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[960px] space-y-8 px-6 py-10">
      <header className="space-y-2 border-b border-[#967060]/40 pb-6">
        <h1 className="text-2xl font-semibold text-[#4A3028]">
          Meeting Continuity Engine
        </h1>
        <p className="text-[15px] text-[#4A3028]">
          Connect recurring meetings with source-linked minutes, carried
          agendas, and pre-meeting briefs.
        </p>
      </header>

      <section aria-labelledby="create-series-heading" className="space-y-3">
        <h2
          id="create-series-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          New series
        </h2>
        <CreateSeriesForm />
      </section>

      <section aria-labelledby="series-list-heading" className="space-y-3">
        <h2
          id="series-list-heading"
          className="text-lg font-semibold text-[#4A3028]"
        >
          Series
        </h2>
        <Suspense
          fallback={
            <p className="text-[15px] text-[#967060]">Loading series…</p>
          }
        >
          <SeriesList />
        </Suspense>
      </section>
    </main>
  );
}
