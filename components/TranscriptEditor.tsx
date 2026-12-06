"use client";

import { useState, type FormEvent } from "react";
import type { TranscriptLine } from "@/lib/schema";
import { Button } from "./Button";

interface TranscriptEditorProps {
  seriesId: string;
  meetingId: string;
  initialLines: TranscriptLine[];
  initialUpdatedAt?: string;
  highlightedLines?: number[];
  onLinesSaved?: (lines: TranscriptLine[], updatedAt?: string) => void;
  canEdit?: boolean;
}

export function TranscriptEditor({
  seriesId,
  meetingId,
  initialLines,
  initialUpdatedAt,
  highlightedLines = [],
  onLinesSaved,
  canEdit = true,
}: TranscriptEditorProps) {
  const highlightedSet = new Set(highlightedLines);
  const [text, setText] = useState(() =>
    initialLines.map((line) => line.text).join("\n")
  );
  const [lines, setLines] = useState<TranscriptLine[]>(initialLines);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(
    initialUpdatedAt
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setConflict(false);
    setSavedNotice(null);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/meetings/${meetingId}/transcript`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, ...(updatedAt ? { updatedAt } : {}) }),
        }
      );

      const data = (await response.json()) as {
        meeting?: { transcriptLines: TranscriptLine[]; updatedAt?: string };
        error?: string;
      };

      if (!response.ok || !data.meeting) {
        if (response.status === 409) setConflict(true);
        setError(data.error ?? "Could not save transcript.");
        return;
      }

      setLines(data.meeting.transcriptLines);
      if (data.meeting.updatedAt) {
        setUpdatedAt(data.meeting.updatedAt);
      }
      onLinesSaved?.(data.meeting.transcriptLines, data.meeting.updatedAt);
      setSavedNotice(
        `Saved ${data.meeting.transcriptLines.length} ${
          data.meeting.transcriptLines.length === 1 ? "line" : "lines"
        }.`
      );
    } catch {
      setError("Network error while saving transcript.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <form
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-lg border border-mocha/40 bg-surface"
        >
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-mocha/30 bg-surface px-4 py-3">
            <div className="flex items-baseline gap-2">
              <label
                htmlFor="transcript-input"
                className="text-base font-semibold text-cocoa"
              >
                Transcript
              </label>
              <span className="text-xs text-cocoa/80">
                {lines.length} {lines.length === 1 ? "line" : "lines"}
              </span>
            </div>
            <Button type="submit" loading={loading} loadingLabel="Saving…">
              Save transcript
            </Button>
          </div>

          <div className="space-y-3 p-4">
            <textarea
              id="transcript-input"
              name="transcript"
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste meeting transcript here…"
              className="w-full rounded-md border border-mocha/70 bg-cloud/50 p-3 font-mono text-[13px] leading-relaxed text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            />

            {savedNotice && (
              <p className="text-sm font-medium text-denim">{savedNotice}</p>
            )}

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
          </div>
        </form>
      )}

      <section aria-labelledby="transcript-lines-heading" className="space-y-3">
        <h2
          id="transcript-lines-heading"
          className="text-lg font-semibold text-cocoa"
        >
          Transcript lines
        </h2>

        {lines.length === 0 ? (
          <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
            No transcript saved yet. Paste one above and click Save transcript.
          </p>
        ) : (
          <ol className="max-h-[540px] divide-y divide-mocha/20 overflow-y-auto rounded-lg border border-mocha/40 bg-surface">
            {lines.map((entry) => {
              const isHighlighted = highlightedSet.has(entry.line);
              return (
                <li
                  key={entry.line}
                  id={`L${entry.line}`}
                  className={`flex gap-3 px-3 py-1.5 font-mono text-[13px] leading-relaxed text-cocoa transition-colors duration-150 ${
                    isHighlighted ? "bg-sky" : ""
                  }`}
                >
                  <span className="w-8 shrink-0 select-none text-right text-cocoa/80">
                    {entry.line}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {entry.text}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
