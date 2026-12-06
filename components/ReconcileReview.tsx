"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ClosureCandidate, ReversalCandidate } from "@/lib/reconcile";
import { Button } from "./Button";

interface ReconcileReviewProps {
  seriesId: string;
  initialSeriesUpdatedAt?: string;
  reversals: ReversalCandidate[];
  closures: ClosureCandidate[];
  canConfirm?: boolean;
}

function formatLineLabel(lines: number[]): string {
  if (lines.length === 0) return "";
  const sorted = [...lines].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return first === last ? `L${first}` : `L${first}–${last}`;
}

export function ReconcileReview({
  seriesId,
  initialSeriesUpdatedAt,
  reversals,
  closures,
  canConfirm = true,
}: ReconcileReviewProps) {
  const router = useRouter();
  const [seriesUpdatedAt, setSeriesUpdatedAt] = useState<string | undefined>(
    initialSeriesUpdatedAt
  );
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>(
    {}
  );
  const [confirmedKeys, setConfirmedKeys] = useState<Record<string, boolean>>(
    {}
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const visibleReversals = reversals.filter((r) => {
    const key = `reversal:${r.earlierItemId}:${r.laterItemId}`;
    return !dismissedKeys[key] && !confirmedKeys[key];
  });

  const visibleClosures = closures.filter((c) => {
    const key = `closure:${c.itemId}:${c.byItemId}`;
    return !dismissedKeys[key] && !confirmedKeys[key];
  });

  if (visibleReversals.length === 0 && visibleClosures.length === 0) {
    return null;
  }

  async function handleConfirm(
    key: string,
    payload: {
      kind: "reversal" | "closure";
      itemId: string;
      byItemId: string;
    }
  ) {
    if (busyKey !== null) return;

    setBusyKey(key);
    setError(null);
    setConflict(false);

    try {
      const response = await fetch(`/api/series/${seriesId}/reconcile/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          ...(seriesUpdatedAt ? { updatedAt: seriesUpdatedAt } : {}),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        series?: { updatedAt?: string };
      };
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        setError(data.error ?? "Could not confirm suggestion.");
        return;
      }

      if (data.series?.updatedAt) {
        setSeriesUpdatedAt(data.series.updatedAt);
      }

      setConfirmedKeys((prev) => ({ ...prev, [key]: true }));
      router.refresh();
    } catch {
      setError("Network error while confirming suggestion.");
    } finally {
      setBusyKey(null);
    }
  }

  function handleDismiss(key: string) {
    setDismissedKeys((prev) => ({ ...prev, [key]: true }));
  }

  return (
    <section aria-labelledby="review-changes-heading" className="space-y-3">
      <h2
        id="review-changes-heading"
        className="text-lg font-semibold text-cocoa"
      >
        Review changes
      </h2>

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
        {visibleReversals.map((rev) => {
          const key = `reversal:${rev.earlierItemId}:${rev.laterItemId}`;
          const isBusy = busyKey === key;

          return (
            <li
              key={key}
              className="space-y-3 rounded-lg border border-mocha/50 bg-surface p-5"
            >
              <span className="inline-block rounded border border-mocha px-2 py-0.5 text-xs font-medium text-cocoa">
                Possible reversal
              </span>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 rounded-md border border-mocha/30 bg-cloud/50 p-3">
                  <p className="text-xs font-medium text-cocoa/80">
                    Earlier decision
                  </p>
                  <p className="text-[15px] text-cocoa">{rev.earlierText}</p>
                  <Link
                    href={`/series/${seriesId}/meetings/${rev.earlierMeetingId}#L${rev.earlierSourceLines[0] ?? 1}`}
                    className="inline-block text-xs font-medium text-denim hover:underline"
                  >
                    {rev.earlierMeetingTitle} (
                    {formatLineLabel(rev.earlierSourceLines)})
                  </Link>
                </div>

                <div className="space-y-1 rounded-md border border-mocha/30 bg-cloud/50 p-3">
                  <p className="text-xs font-medium text-cocoa/80">
                    Later decision
                  </p>
                  <p className="text-[15px] text-cocoa">{rev.laterText}</p>
                  <Link
                    href={`/series/${seriesId}/meetings/${rev.laterMeetingId}#L${rev.laterSourceLines[0] ?? 1}`}
                    className="inline-block text-xs font-medium text-denim hover:underline"
                  >
                    {rev.laterMeetingTitle} (
                    {formatLineLabel(rev.laterSourceLines)})
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canConfirm && (
                  <Button
                    type="button"
                    variant="primary"
                    loading={isBusy}
                    loadingLabel="Confirming…"
                    disabled={busyKey !== null}
                    onClick={() =>
                      handleConfirm(key, {
                        kind: "reversal",
                        itemId: rev.earlierItemId,
                        byItemId: rev.laterItemId,
                      })
                    }
                    className="px-3 py-1.5 text-sm"
                  >
                    Confirm
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busyKey !== null}
                  onClick={() => handleDismiss(key)}
                  className="px-3 py-1.5 text-sm"
                >
                  Dismiss
                </Button>
              </div>
            </li>
          );
        })}

        {visibleClosures.map((closure) => {
          const key = `closure:${closure.itemId}:${closure.byItemId}`;
          const isBusy = busyKey === key;

          return (
            <li
              key={key}
              className="space-y-3 rounded-lg border border-mocha/50 bg-surface p-5"
            >
              <span className="inline-block rounded border border-mocha px-2 py-0.5 text-xs font-medium text-cocoa">
                Suggested done
              </span>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 rounded-md border border-mocha/30 bg-cloud/50 p-3">
                  <p className="text-xs font-medium text-cocoa/80">
                    Open action
                  </p>
                  <p className="text-[15px] text-cocoa">{closure.itemText}</p>
                  <Link
                    href={`/series/${seriesId}/meetings/${closure.meetingId}#L${closure.sourceLines[0] ?? 1}`}
                    className="inline-block text-xs font-medium text-denim hover:underline"
                  >
                    {closure.meetingTitle} (
                    {formatLineLabel(closure.sourceLines)})
                  </Link>
                </div>

                <div className="space-y-1 rounded-md border border-mocha/30 bg-cloud/50 p-3">
                  <p className="text-xs font-medium text-cocoa/80">
                    Reported in later meeting
                  </p>
                  <p className="text-[15px] text-cocoa">{closure.byItemText}</p>
                  <Link
                    href={`/series/${seriesId}/meetings/${closure.byMeetingId}#L${closure.bySourceLines[0] ?? 1}`}
                    className="inline-block text-xs font-medium text-denim hover:underline"
                  >
                    {closure.byMeetingTitle} (
                    {formatLineLabel(closure.bySourceLines)})
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canConfirm && (
                  <Button
                    type="button"
                    variant="primary"
                    loading={isBusy}
                    loadingLabel="Confirming…"
                    disabled={busyKey !== null}
                    onClick={() =>
                      handleConfirm(key, {
                        kind: "closure",
                        itemId: closure.itemId,
                        byItemId: closure.byItemId,
                      })
                    }
                    className="px-3 py-1.5 text-sm"
                  >
                    Confirm
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busyKey !== null}
                  onClick={() => handleDismiss(key)}
                  className="px-3 py-1.5 text-sm"
                >
                  Dismiss
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
