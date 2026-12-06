import { randomUUID } from "node:crypto";
import type { Meeting, Series } from "./schema";
import { normalizeTranscript } from "./text";

export const MAX_SERIES_NAME_LENGTH = 120;
export const MAX_MEETING_TITLE_LENGTH = 200;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export type IngestErrorCode =
  | "INVALID_NAME"
  | "INVALID_TITLE"
  | "INVALID_DATE"
  | "MEETING_NOT_FOUND"
  | "TRANSCRIPT_TOO_LARGE";

export type IngestError = {
  code: IngestErrorCode;
  message: string;
};

export type IngestResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: IngestError };

function isValidIsoDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function createSeries(name: string): IngestResult<Series> {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_SERIES_NAME_LENGTH) {
    return {
      ok: false,
      error: {
        code: "INVALID_NAME",
        message: `Series name must be between 1 and ${MAX_SERIES_NAME_LENGTH} characters.`,
      },
    };
  }

  return {
    ok: true,
    value: {
      id: randomUUID(),
      name: trimmed,
      meetings: [],
    },
  };
}

export function addMeeting(
  series: Series,
  input: { title: string; date: string }
): IngestResult<{ series: Series; meeting: Meeting }> {
  const trimmedTitle = input.title.trim();
  if (
    trimmedTitle.length === 0 ||
    trimmedTitle.length > MAX_MEETING_TITLE_LENGTH
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_TITLE",
        message: `Meeting title must be between 1 and ${MAX_MEETING_TITLE_LENGTH} characters.`,
      },
    };
  }

  const trimmedDate = input.date.trim();
  if (!isValidIsoDate(trimmedDate)) {
    return {
      ok: false,
      error: {
        code: "INVALID_DATE",
        message: "Meeting date must be a valid YYYY-MM-DD date.",
      },
    };
  }

  const meeting: Meeting = {
    id: randomUUID(),
    title: trimmedTitle,
    date: trimmedDate,
    transcriptLines: [],
    items: [],
    status: "not_extracted",
  };

  return {
    ok: true,
    value: {
      series: {
        ...series,
        meetings: [...series.meetings, meeting],
      },
      meeting,
    },
  };
}

export function attachTranscript(
  series: Series,
  meetingId: string,
  rawText: string
): IngestResult<{ series: Series; meeting: Meeting }> {
  const meetingIndex = series.meetings.findIndex((m) => m.id === meetingId);
  if (meetingIndex < 0) {
    return {
      ok: false,
      error: {
        code: "MEETING_NOT_FOUND",
        message: `Meeting "${meetingId}" was not found in this series.`,
      },
    };
  }

  const normalized = normalizeTranscript(rawText);
  if (!normalized.ok) {
    return {
      ok: false,
      error: {
        code: "TRANSCRIPT_TOO_LARGE",
        message: normalized.error.message,
      },
    };
  }

  const existing = series.meetings[meetingIndex];
  const updatedMeeting: Meeting = {
    ...existing,
    transcriptLines: normalized.value,
    items: [],
    status: "not_extracted",
  };

  const nextMeetings = [...series.meetings];
  nextMeetings[meetingIndex] = updatedMeeting;

  return {
    ok: true,
    value: {
      series: {
        ...series,
        meetings: nextMeetings,
      },
      meeting: updatedMeeting,
    },
  };
}
