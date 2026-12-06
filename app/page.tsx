import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CreateSeriesForm } from "@/components/CreateSeriesForm";
import { roleFor } from "@/lib/access";
import { getSessionEmail } from "@/lib/auth";
import { listSeries } from "@/lib/store";

async function SeriesList() {
  await connection();
  const email = await getSessionEmail();
  if (!email) {
    redirect("/login");
  }

  const result = await listSeries();

  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-overdue">
        Could not load series. Please try again.
      </p>
    );
  }

  const seriesList = result.value.filter(
    (series) => roleFor(series, email) !== null
  );

  if (seriesList.length === 0) {
    return (
      <p className="rounded-lg border border-mocha/40 bg-surface p-6 text-[15px] text-cocoa">
        No series yet. Create your first one.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {seriesList.map((series) => (
        <li
          key={series.id}
          className="flex items-center justify-between gap-4 rounded-lg border border-mocha/40 bg-surface p-5 transition duration-150 ease-out hover:border-denim/60"
        >
          <div className="min-w-0 space-y-1">
            <p className="truncate text-base font-semibold text-cocoa">
              {series.name}
            </p>
            <p className="text-sm text-cocoa/80">
              {series.meetings.length}{" "}
              {series.meetings.length === 1 ? "meeting" : "meetings"}
            </p>
          </div>
          <Link
            href={`/series/${series.id}`}
            className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium text-denim transition duration-150 ease-out hover:bg-sky/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Open
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[960px] space-y-8 px-4 py-8 sm:px-6">
      <div className="space-y-2 border-b border-mocha/30 pb-6">
        <Breadcrumbs items={[{ label: "Series" }]} />
        <h1 className="text-2xl font-semibold text-cocoa">Meeting series</h1>
        <p className="text-[15px] text-cocoa">
          Connect recurring meetings with source-linked minutes, carried
          agendas, and pre-meeting briefs.
        </p>
      </div>

      <section
        aria-labelledby="create-series-heading"
        className="rounded-lg border border-mocha/40 bg-surface p-5 space-y-3"
      >
        <h2
          id="create-series-heading"
          className="text-lg font-semibold text-cocoa"
        >
          New series
        </h2>
        <CreateSeriesForm />
      </section>

      <section aria-labelledby="series-list-heading" className="space-y-3">
        <h2
          id="series-list-heading"
          className="text-lg font-semibold text-cocoa"
        >
          All series
        </h2>
        <Suspense
          fallback={
            <p className="text-[15px] text-cocoa/80">Loading series…</p>
          }
        >
          <SeriesList />
        </Suspense>
      </section>
    </main>
  );
}
