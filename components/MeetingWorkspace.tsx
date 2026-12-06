"use client";

import { useState } from "react";
import type { Item, MeetingStatus, TranscriptLine } from "@/lib/schema";
import { MinutesPanel } from "./MinutesPanel";
import { TranscriptEditor } from "./TranscriptEditor";

interface MeetingWorkspaceProps {
  seriesId: string;
  meetingId: string;
  initialLines: TranscriptLine[];
  initialItems: Item[];
  initialStatus: MeetingStatus;
  initialUpdatedAt?: string;
  canSaveTranscript?: boolean;
  canExtract?: boolean;
}

export function MeetingWorkspace({
  seriesId,
  meetingId,
  initialLines,
  initialItems,
  initialStatus,
  initialUpdatedAt,
  canSaveTranscript = true,
  canExtract = true,
}: MeetingWorkspaceProps) {
  const [lines, setLines] = useState<TranscriptLine[]>(initialLines);
  const [items, setItems] = useState<Item[]>(initialItems);
  const [status, setStatus] = useState<MeetingStatus>(initialStatus);
  const [meetingUpdatedAt, setMeetingUpdatedAt] = useState<string | undefined>(
    initialUpdatedAt
  );
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractConflict, setExtractConflict] = useState(false);
  const [highlightedLines, setHighlightedLines] = useState<number[]>([]);

  async function handleExtract() {
    if (extracting) return;

    setExtracting(true);
    setExtractError(null);
    setExtractConflict(false);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/meetings/${meetingId}/extract`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            force: status === "extracted",
            ...(meetingUpdatedAt ? { updatedAt: meetingUpdatedAt } : {}),
          }),
        }
      );

      const data = (await response.json()) as {
        meeting?: {
          items: Item[];
          status: MeetingStatus;
          updatedAt?: string;
        };
        error?: string;
      };

      if (!response.ok || !data.meeting) {
        if (response.status === 409) {
          setExtractConflict(true);
        } else {
          setStatus("extraction_failed");
        }
        setExtractError(data.error ?? "Extraction failed. Please try again.");
        return;
      }

      setItems(data.meeting.items);
      setStatus(data.meeting.status);
      if (data.meeting.updatedAt) {
        setMeetingUpdatedAt(data.meeting.updatedAt);
      }
    } catch {
      setExtractError("Network error while extracting minutes.");
    } finally {
      setExtracting(false);
    }
  }

  function handleLinesSaved(savedLines: TranscriptLine[], savedUpdatedAt?: string) {
    setLines(savedLines);
    setItems([]);
    setStatus("not_extracted");
    if (savedUpdatedAt) {
      setMeetingUpdatedAt(savedUpdatedAt);
    }
    setExtractError(null);
    setExtractConflict(false);
    setHighlightedLines([]);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0">
        <TranscriptEditor
          seriesId={seriesId}
          meetingId={meetingId}
          initialLines={initialLines}
          initialUpdatedAt={initialUpdatedAt}
          highlightedLines={highlightedLines}
          onLinesSaved={handleLinesSaved}
          canEdit={canSaveTranscript}
        />
      </div>

      <div className="min-w-0">
        <MinutesPanel
          seriesId={seriesId}
          items={items}
          status={status}
          hasTranscript={lines.length > 0}
          extracting={extracting}
          error={extractError}
          conflict={extractConflict}
          onExtract={handleExtract}
          onSelectSourceLines={setHighlightedLines}
          canExtract={canExtract}
        />
      </div>
    </div>
  );
}
