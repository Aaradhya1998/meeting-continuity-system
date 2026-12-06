"use client";

import { useState, type FormEvent } from "react";
import type { TranscriptLine } from "@/lib/schema";
import { Button } from "./Button";

interface TranscriptEditorProps {
  seriesId: string;
  meetingId: string;
  initialLines: TranscriptLine[];
  highlightedLines?: number[];
  onLinesSaved?: (lines: TranscriptLine[]) => void;
}

export function TranscriptEditor({
  seriesId,
  meetingId,
  initialLines,
  highlightedLines = [],
  onLinesSaved,
}: TranscriptEditorProps) {
  const highlightedSet = new Set(highlightedLines);
  const [text, setText] = useState(() =>
    initialLines.map((line) => line.text).join("\n")
  );
  const [lines, setLines] = useState<TranscriptLine[]>(initialLines);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setSavedNotice(null);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/meetings/${meetingId}/transcript`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        }
      );

      const data = (await response.json()) as {
        meeting?: { transcriptLines: TranscriptLine[] };
        error?: string;
      };

      if (!response.ok || !data.meeting) {
        setError(data.error ?? "Could not save transcript.");
        return;
      }

      setLines(data.meeting.transcriptLines);
      onLinesSaved?.(data.meeting.transcriptLines);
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
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-3">
        <label
          htmlFor="transcript-input"
          className="block text-sm font-medium text-[#4A3028]"
        >
          Paste transcript
        </label>
        <textarea
          id="transcript-input"
          name="transcript"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste meeting transcript here…"
          className="w-full rounded-md border border-[#967060] bg-[#F3FAFF] p-3 font-mono text-[13px] leading-relaxed text-[#4A3028] placeholder:text-[#967060] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
        />

        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={loading} loadingLabel="Saving…">
            Save transcript
          </Button>
          {savedNotice && (
            <span className="text-sm font-medium text-[#426B8F]">
              {savedNotice}
            </span>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#B91C1C]">
            {error}
          </p>
        )}
      </form>

      <section aria-labelledby="transcript-lines-heading" className="space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#967060]/40 pb-2">
          <h2
            id="transcript-lines-heading"
            className="text-lg font-semibold text-[#4A3028]"
          >
            Transcript lines
          </h2>
          <span className="text-sm text-[#967060]">
            {lines.length} {lines.length === 1 ? "line" : "lines"}
          </span>
        </div>

        {lines.length === 0 ? (
          <p className="text-[15px] text-[#967060]">
            No transcript saved yet. Paste one above and click Save transcript.
          </p>
        ) : (
          <ol className="divide-y divide-[#967060]/20 rounded-md border border-[#967060]/50 bg-[#F3FAFF]">
            {lines.map((entry) => {
              const isHighlighted = highlightedSet.has(entry.line);
              return (
                <li
                  key={entry.line}
                  id={`L${entry.line}`}
                  className={`flex gap-4 px-3 py-1.5 font-mono text-[13px] leading-relaxed text-[#4A3028] transition-colors duration-150 ${
                    isHighlighted ? "bg-[#A9D8FF]" : ""
                  }`}
                >
                  <span className="w-10 shrink-0 select-none text-right text-[#967060]">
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
