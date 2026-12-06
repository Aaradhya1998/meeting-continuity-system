import { applyCarryMatching } from "./carry";
import {
  applyFlags,
  buildPrompt,
  ModelOutputSchema,
  parseModelOutput,
  toStoredItems,
  verifyItems,
  type RawExtractedItem,
} from "./extract";
import { isValidId } from "./ids";
import { extractJson } from "./llm";
import type { Meeting, Series } from "./schema";
import { getSeries, saveSeries } from "./store";

export type ExtractServiceErrorCode =
  | "INVALID_ID"
  | "SERIES_NOT_FOUND"
  | "MEETING_NOT_FOUND"
  | "NO_TRANSCRIPT"
  | "EXTRACTION_FAILED"
  | "STORAGE_ERROR";

export type ExtractServiceError = {
  code: ExtractServiceErrorCode;
  message: string;
};

export type ExtractServiceResult =
  | { ok: true; value: Meeting }
  | { ok: false; error: ExtractServiceError };

export interface ExtractMeetingOptions {
  force?: boolean;
  baseDir?: string;
  initialSeries?: Series;
}

const EXTRACTION_DEADLINE_MS = 55_000;
const MIN_RETRY_REMAINING_MS = 25_000;

function updateMeetingInSeries(series: Series, updated: Meeting): Series {
  return {
    ...series,
    meetings: series.meetings.map((m) => (m.id === updated.id ? updated : m)),
  };
}

function logParseFailure(attempt: number, raw: string): void {
  console.error(`[extract] parse_failed attempt=${attempt}`);
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i.exec(trimmed);
  const cleaned = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    const parsedJson: unknown = JSON.parse(cleaned);
    const validated = ModelOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      for (const issue of validated.error.issues) {
        const issuePath =
          issue.path.length > 0 ? issue.path.join(".") : "<root>";
        console.error(
          `[extract] validation_issues paths=${issuePath} code=${issue.code}`
        );
      }
    }
  } catch {
    // Non-JSON failure already logged via parse_failed.
  }
}

async function runExtractionWithRetry(
  prompt: string,
  deadlineMs: number
): Promise<
  { ok: true; value: RawExtractedItem[] } | { ok: false; error: string }
> {
  const firstRemainingMs = deadlineMs - Date.now();
  if (firstRemainingMs <= 0) {
    console.error("[extract] groq_timeout");
    return {
      ok: false,
      error: "Extraction took too long. Please try again.",
    };
  }

  const firstCall = await extractJson(prompt, firstRemainingMs);
  if (!firstCall.ok) {
    return { ok: false, error: firstCall.error };
  }

  const firstParse = parseModelOutput(firstCall.value);
  if (firstParse.ok) {
    return firstParse;
  }
  logParseFailure(1, firstCall.value);

  // Retry once on parsing or validation failure if enough time remains in the budget.
  const retryRemainingMs = deadlineMs - Date.now();
  if (retryRemainingMs < MIN_RETRY_REMAINING_MS) {
    return { ok: false, error: firstParse.error };
  }

  const secondCall = await extractJson(prompt, retryRemainingMs);
  if (!secondCall.ok) {
    return { ok: false, error: secondCall.error };
  }

  const secondParse = parseModelOutput(secondCall.value);
  if (!secondParse.ok) {
    logParseFailure(2, secondCall.value);
    return { ok: false, error: secondParse.error };
  }

  return secondParse;
}

export async function extractMeeting(
  seriesId: string,
  meetingId: string,
  options: ExtractMeetingOptions = {}
): Promise<ExtractServiceResult> {
  const deadlineMs = Date.now() + EXTRACTION_DEADLINE_MS;
  if (!isValidId(seriesId) || !isValidId(meetingId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: "Invalid series or meeting ID.",
      },
    };
  }

  const { force = false, baseDir, initialSeries } = options;
  let series: Series;
  if (initialSeries && initialSeries.id === seriesId) {
    series = initialSeries;
  } else {
    const seriesResult = await getSeries(seriesId, baseDir);
    if (!seriesResult.ok) {
      if (seriesResult.error.code === "NOT_FOUND") {
        return {
          ok: false,
          error: {
            code: "SERIES_NOT_FOUND",
            message: seriesResult.error.message,
          },
        };
      }
      return {
        ok: false,
        error: {
          code: "STORAGE_ERROR",
          message: "Failed to load series.",
        },
      };
    }
    series = seriesResult.value;
  }
  const meeting = series.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    return {
      ok: false,
      error: {
        code: "MEETING_NOT_FOUND",
        message: `Meeting "${meetingId}" was not found.`,
      },
    };
  }

  if (meeting.transcriptLines.length === 0) {
    return {
      ok: false,
      error: {
        code: "NO_TRANSCRIPT",
        message: "Save a transcript before extracting minutes.",
      },
    };
  }

  if (meeting.status === "extracted" && !force) {
    return { ok: true, value: meeting };
  }

  const pendingMeeting: Meeting = {
    ...meeting,
    status: "pending",
  };
  const pendingSave = await saveSeries(
    updateMeetingInSeries(series, pendingMeeting),
    baseDir
  );
  if (!pendingSave.ok) {
    return {
      ok: false,
      error: {
        code: "STORAGE_ERROR",
        message: "Failed to update meeting status.",
      },
    };
  }

  const prompt = buildPrompt(meeting.transcriptLines);
  const extractionResult = await runExtractionWithRetry(prompt, deadlineMs);

  if (!extractionResult.ok) {
    const failedMeeting: Meeting = {
      ...pendingMeeting,
      status: "extraction_failed",
    };
    await saveSeries(
      updateMeetingInSeries(pendingSave.value, failedMeeting),
      baseDir
    );
    return {
      ok: false,
      error: {
        code: "EXTRACTION_FAILED",
        message: extractionResult.error,
      },
    };
  }

  const verified = verifyItems(
    extractionResult.value,
    meeting.transcriptLines,
    meeting.date
  );
  const flagged = verified.map(applyFlags);
  const storedItems = applyCarryMatching(
    pendingSave.value,
    meeting.id,
    toStoredItems(flagged, meeting.id)
  );

  const extractedMeeting: Meeting = {
    ...pendingMeeting,
    items: storedItems,
    status: "extracted",
  };

  const finalSave = await saveSeries(
    updateMeetingInSeries(pendingSave.value, extractedMeeting),
    baseDir
  );
  if (!finalSave.ok) {
    return {
      ok: false,
      error: {
        code: "STORAGE_ERROR",
        message: "Failed to save extracted minutes.",
      },
    };
  }

  return { ok: true, value: extractedMeeting };
}
