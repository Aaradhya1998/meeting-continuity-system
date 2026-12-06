"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Item, ItemFlag, ItemType, MeetingStatus } from "@/lib/schema";
import { Button } from "./Button";

const SECTION_ORDER: Array<{ type: ItemType; heading: string }> = [
  { type: "decision", heading: "Decisions" },
  { type: "action", heading: "Actions" },
  { type: "dissent", heading: "Dissent" },
  { type: "deferred", heading: "Deferred" },
];

const FLAG_LABELS: Record<ItemFlag, string> = {
  needs_owner: "Needs owner",
  no_due_date: "No due date",
  unclear: "Unclear",
  unverified: "Unverified",
  carried: "Carried",
  ambiguous_match: "Ambiguous match",
};

const TYPE_LABELS: Record<ItemType, string> = {
  decision: "Decision",
  action: "Action",
  dissent: "Dissent",
  deferred: "Deferred",
};

const TYPE_STYLES: Record<ItemType, { border: string; text: string }> = {
  decision: { border: "border-l-denim", text: "text-denim" },
  action: { border: "border-l-denim", text: "text-denim" },
  deferred: { border: "border-l-mocha", text: "text-cocoa/80" },
  dissent: { border: "border-l-cocoa", text: "text-cocoa" },
};

function formatSourceRange(sourceLines: number[]): {
  shortLabel: string;
  ariaLabel: string;
  firstLine: number;
} {
  const sorted = [...sourceLines].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) {
    return {
      shortLabel: `Source L${first}`,
      ariaLabel: `Source line ${first}`,
      firstLine: first,
    };
  }
  return {
    shortLabel: `Source L${first}–${last}`,
    ariaLabel: `Source lines ${first} to ${last}`,
    firstLine: first,
  };
}

interface MinutesPanelProps {
  seriesId: string;
  items: Item[];
  status: MeetingStatus;
  hasTranscript: boolean;
  extracting: boolean;
  error: string | null;
  conflict?: boolean;
  onExtract: () => void;
  onSelectSourceLines: (lines: number[]) => void;
  canExtract?: boolean;
}

export function MinutesPanel({
  seriesId,
  items,
  status,
  hasTranscript,
  extracting,
  error,
  conflict = false,
  onExtract,
  onSelectSourceLines,
  canExtract = true,
}: MinutesPanelProps) {
  const groupedItems = useMemo(() => {
    const map = new Map<ItemType, Item[]>();
    for (const { type } of SECTION_ORDER) {
      map.set(type, []);
    }
    for (const item of items) {
      map.get(item.type)?.push(item);
    }
    return map;
  }, [items]);

  function handleSourceClick(lines: number[]) {
    onSelectSourceLines(lines);
    const first = Math.min(...lines);
    const target = document.getElementById(`L${first}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <section aria-labelledby="minutes-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mocha/40 bg-surface px-4 py-3">
        <h2 id="minutes-heading" className="text-lg font-semibold text-cocoa">
          Minutes
        </h2>
        {canExtract && (
          <Button
            type="button"
            onClick={onExtract}
            loading={extracting}
            loadingLabel="Extracting…"
            disabled={!hasTranscript}
          >
            {status === "extracted" ? "Re-extract minutes" : "Extract minutes"}
          </Button>
        )}
      </div>

      {!hasTranscript && (
        <p className="rounded-xl border border-dashed border-mocha bg-cloud p-6 text-[15px] text-cocoa">
          Save a transcript before extracting minutes.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mocha/60 bg-surface p-4"
        >
          <p className="text-[15px] text-overdue">{error}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={
              conflict ? () => window.location.reload() : onExtract
            }
            disabled={!conflict && (extracting || !hasTranscript)}
          >
            {conflict ? "Reload" : "Try again"}
          </Button>
        </div>
      )}

      {status === "extracted" && items.length === 0 && !error && (
        <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
          No decisions, actions, dissent, or deferred items were found in this
          transcript.
        </p>
      )}

      {items.length > 0 && (
        <div className="space-y-6">
          {SECTION_ORDER.map(({ type, heading }) => {
            const group = groupedItems.get(type) ?? [];
            if (group.length === 0) return null;

            return (
              <div key={type} className="space-y-2.5">
                <h3 className="text-base font-semibold text-cocoa">
                  {heading}
                </h3>
                <ul className="space-y-2.5">
                  {group.map((item) => {
                    const source = formatSourceRange(item.sourceLines);
                    const typeStyle = TYPE_STYLES[item.type];

                    return (
                      <li
                        key={item.id}
                        className={`space-y-2 rounded-lg border border-mocha/40 border-l-4 ${typeStyle.border} bg-surface p-4`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <span
                              className={`block text-xs font-semibold uppercase tracking-wide ${typeStyle.text}`}
                            >
                              {TYPE_LABELS[item.type]}
                            </span>
                            <p className="break-words text-[15px] text-cocoa">
                              {item.text}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label={source.ariaLabel}
                            onClick={() => handleSourceClick(item.sourceLines)}
                            className="shrink-0 px-2.5 py-1 text-sm"
                          >
                            {source.shortLabel}
                          </Button>
                        </div>

                        {(item.owner ||
                          item.dueDate ||
                          item.flags.length > 0 ||
                          item.supersededBy) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-cocoa/80">
                            {item.supersededBy && item.supersededMeetingId && (
                              <Link
                                href={`/series/${seriesId}/meetings/${item.supersededMeetingId}`}
                                className="rounded border border-mocha px-2 py-0.5 font-medium text-denim hover:underline"
                              >
                                Superseded
                              </Link>
                            )}
                            {item.owner && (
                              <span className="text-cocoa">
                                Owner: {item.owner}
                              </span>
                            )}
                            {item.dueDate && (
                              <span className="font-mono">
                                Due: {item.dueDate}
                              </span>
                            )}
                            {item.flags.map((flag) => (
                              <span
                                key={flag}
                                className="rounded border border-mocha px-2 py-0.5 text-cocoa"
                              >
                                {FLAG_LABELS[flag]}
                              </span>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
