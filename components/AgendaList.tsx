"use client";

import Link from "next/link";
import { useState } from "react";
import type { AgendaEntry } from "@/lib/carry";
import type { ClosureCandidate } from "@/lib/reconcile";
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
  initialSeriesUpdatedAt?: string;
  suggestedClosures?: Record<string, ClosureCandidate>;
  canMarkDone?: boolean;
  canConfirmReconcile?: boolean;
}

export function AgendaList({
  seriesId,
  initialEntries,
  initialSeriesUpdatedAt,
  suggestedClosures = {},
  canMarkDone = true,
  canConfirmReconcile = true,
}: AgendaListProps) {
  const [doneIds, setDoneIds] = useState<Record<string, boolean>>({});
  const [seriesUpdatedAt, setSeriesUpdatedAt] = useState<string | undefined>(
    initialSeriesUpdatedAt
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  async function handleMarkDone(itemId: string) {
    if (savingId !== null || doneIds[itemId]) return;

    setSavingId(itemId);
    setError(null);
    setConflict(false);

    try {
      const response = await fetch(`/api/series/${seriesId}/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "done",
          ...(seriesUpdatedAt ? { updatedAt: seriesUpdatedAt } : {}),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        updatedAt?: string;
      };
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        setError(data.error ?? "Could not update item status.");
        return;
      }

      if (data.updatedAt) {
        setSeriesUpdatedAt(data.updatedAt);
      }
      setDoneIds((prev) => ({ ...prev, [itemId]: true }));
    } catch {
      setError("Network error while updating item status.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmClosure(itemId: string, byItemId: string) {
    if (savingId !== null || doneIds[itemId]) return;

    setSavingId(itemId);
    setError(null);
    setConflict(false);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/reconcile/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "closure",
            itemId,
            byItemId,
            ...(seriesUpdatedAt ? { updatedAt: seriesUpdatedAt } : {}),
          }),
        }
      );

      const data = (await response.json()) as {
        error?: string;
        series?: { updatedAt?: string };
      };
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        setError(data.error ?? "Could not confirm closure.");
        return;
      }

      if (data.series?.updatedAt) {
        setSeriesUpdatedAt(data.series.updatedAt);
      }
      setDoneIds((prev) => ({ ...prev, [itemId]: true }));
    } catch {
      setError("Network error while confirming closure.");
    } finally {
      setSavingId(null);
    }
  }

  if (initialEntries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
        Nothing carried forward yet. Open actions and deferred items will appear here.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-overdue">{error}</p>
          {conflict && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => window.location.reload()}
              className="px-2.5 py-1 text-xs"
            >
              Reload
            </Button>
          )}
        </div>
      )}

      <ul className="space-y-3">
        {initialEntries.map((entry) => {
          const isDone = Boolean(doneIds[entry.id]);
          const isSaving = savingId === entry.id;
          const isCarried = entry.flags.includes("carried");
          const isAction = entry.type === "action";

          return (
            <li
              key={entry.id}
              className={`space-y-2.5 rounded-lg border border-mocha/40 border-l-4 ${
                isAction ? "border-l-denim" : "border-l-mocha"
              } ${isCarried ? "bg-sky/20" : "bg-surface"} p-5`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <span
                    className={`block text-xs font-semibold uppercase tracking-wide ${
                      isAction ? "text-denim" : "text-cocoa/80"
                    }`}
                  >
                    {isAction ? "Action" : "Deferred"}
                  </span>
                  <p
                    className={`break-words text-[15px] ${
                      isDone ? "text-cocoa/70 line-through" : "text-cocoa"
                    }`}
                  >
                    {entry.text}
                  </p>
                </div>

                {isDone ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium text-denim">
                    <span aria-hidden="true">✓</span>
                    <span>Done</span>
                  </span>
                ) : (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canConfirmReconcile && suggestedClosures[entry.id] && (
                      <Button
                        type="button"
                        variant="secondary"
                        loading={isSaving}
                        loadingLabel="Saving…"
                        disabled={savingId !== null}
                        onClick={() =>
                          handleConfirmClosure(
                            entry.id,
                            suggestedClosures[entry.id].byItemId
                          )
                        }
                        className="px-2.5 py-1 text-sm"
                      >
                        Confirm
                      </Button>
                    )}
                    {canMarkDone && (
                      <Button
                        type="button"
                        variant="ghost"
                        loading={isSaving}
                        loadingLabel="Saving…"
                        disabled={savingId !== null}
                        onClick={() => handleMarkDone(entry.id)}
                        className="px-2.5 py-1 text-sm"
                      >
                        Mark done
                      </Button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-cocoa/80">
                {suggestedClosures[entry.id] && !isDone && (
                  <span className="rounded border border-mocha px-2 py-0.5 font-medium text-denim">
                    Suggested done
                  </span>
                )}
                <span className="text-cocoa">
                  {entry.owner ? `Owner: ${entry.owner}` : "No owner"}
                </span>
                {entry.dueDate && (
                  <span className="font-mono">Due: {entry.dueDate}</span>
                )}
                <span>
                  Age: {entry.ageDays} {entry.ageDays === 1 ? "day" : "days"}
                </span>
                <Link
                  href={`/series/${seriesId}/meetings/${entry.meetingId}`}
                  className="font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  From: {entry.meetingTitle}
                </Link>
                {entry.flags.map((flag) => (
                  <span
                    key={flag}
                    className="rounded border border-mocha px-2 py-0.5 text-cocoa"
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
