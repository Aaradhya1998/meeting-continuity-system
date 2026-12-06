"use client";

import Link from "next/link";
import { useState } from "react";
import type { AgendaEntry } from "@/lib/carry";
import type { ItemFlag } from "@/lib/schema";
import { Button } from "./Button";

const FLAG_LABELS: Record<ItemFlag, string> = {
  needs_owner: "Needs owner",
  no_due_date: "No due date",
  unclear: "Unclear",
  unverified: "Unverified",
  carried: "Carried",
  ambiguous_match: "Ambiguous match",
};

interface AgendaListProps {
  seriesId: string;
  initialEntries: AgendaEntry[];
}

export function AgendaList({ seriesId, initialEntries }: AgendaListProps) {
  const [doneIds, setDoneIds] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleMarkDone(itemId: string) {
    if (savingId !== null || doneIds[itemId]) return;

    setSavingId(itemId);
    setError(null);

    try {
      const response = await fetch(`/api/series/${seriesId}/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done" }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not update item status.");
        return;
      }

      setDoneIds((prev) => ({ ...prev, [itemId]: true }));
    } catch {
      setError("Network error while updating item status.");
    } finally {
      setSavingId(null);
    }
  }

  if (initialEntries.length === 0) {
    return (
      <p className="rounded-md border border-[#967060]/50 bg-[#F3FAFF] p-6 text-[15px] text-[#4A3028]">
        Nothing carried forward yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {error}
        </p>
      )}

      <ul className="divide-y divide-[#967060]/30 rounded-md border border-[#967060]/60 bg-[#F3FAFF]">
        {initialEntries.map((entry) => {
          const isDone = Boolean(doneIds[entry.id]);
          const isSaving = savingId === entry.id;

          return (
            <li key={entry.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-[#4A3028]">
                    {entry.type === "action" ? "Action" : "Deferred"}
                  </span>
                  <p
                    className={`text-[15px] ${
                      isDone ? "text-[#967060] line-through" : "text-[#4A3028]"
                    }`}
                  >
                    {entry.text}
                  </p>
                </div>

                {isDone ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium text-[#426B8F]">
                    <span aria-hidden="true">✓</span>
                    <span>Done</span>
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    loading={isSaving}
                    loadingLabel="Saving…"
                    disabled={savingId !== null}
                    onClick={() => handleMarkDone(entry.id)}
                    className="shrink-0 px-2.5 py-1 text-sm"
                  >
                    Mark done
                  </Button>
                )}
              </div>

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
                  href={`/series/${seriesId}/meetings/${entry.meetingId}`}
                  className="text-[#426B8F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
                >
                  From: {entry.meetingTitle}
                </Link>
                {entry.flags.map((flag) => (
                  <span
                    key={flag}
                    className="rounded border border-[#967060] px-2 py-0.5 text-[#4A3028]"
                  >
                    {FLAG_LABELS[flag]}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
