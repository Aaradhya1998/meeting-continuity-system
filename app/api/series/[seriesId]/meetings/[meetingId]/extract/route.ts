import { NextResponse } from "next/server";
import { z } from "zod";
import {
  EXTRACT_RATE_LIMIT_MAX,
  EXTRACT_RATE_LIMIT_WINDOW_MS,
} from "@/lib/constants";
import { extractMeeting } from "@/lib/extract-service";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { requireSeriesAccess } from "@/lib/route-guard";
import { CONFLICT_ERROR_MESSAGE, timestampsDiffer } from "@/lib/store-json";
import { jsonError } from "../../../../../_helpers";

// 60 seconds is the Vercel Hobby plan limit and may be raised on higher plans.
export const maxDuration = 60;

const ExtractBodySchema = z.object({
  force: z.boolean().optional(),
  updatedAt: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string; meetingId: string }> }
) {
  const { seriesId, meetingId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "extract", [
    { id: meetingId, label: "meeting ID" },
  ]);
  if (!guard.ok) {
    return guard.response;
  }
  const access = guard.access;

  const rateLimit = checkRateLimit(
    `extract:${hashRateLimitKey(access.email)}:${seriesId}`,
    EXTRACT_RATE_LIMIT_MAX,
    EXTRACT_RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: "Too many extraction requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  let force = false;
  let expectedMeetingUpdatedAt: string | undefined;
  const rawBody = await request.text();
  if (rawBody.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return jsonError(400, "Request body must be valid JSON.");
    }
    const parsed = ExtractBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      return jsonError(400, "Invalid request payload.");
    }
    force = parsed.data.force ?? false;
    expectedMeetingUpdatedAt = parsed.data.updatedAt;
  }

  const existingMeeting = access.series.meetings.find(
    (m) => m.id === meetingId
  );
  if (
    expectedMeetingUpdatedAt !== undefined &&
    existingMeeting?.updatedAt &&
    timestampsDiffer(existingMeeting.updatedAt, expectedMeetingUpdatedAt)
  ) {
    return jsonError(409, CONFLICT_ERROR_MESSAGE);
  }

  const result = await extractMeeting(seriesId, meetingId, {
    force,
    initialSeries: access.series,
  });
  if (!result.ok) {
    console.error(`[extract] route_failure reason=${result.error.code}`);
    switch (result.error.code) {
      case "INVALID_ID":
        return jsonError(400, result.error.message);
      case "SERIES_NOT_FOUND":
      case "MEETING_NOT_FOUND":
        return jsonError(404, result.error.message);
      case "NO_TRANSCRIPT":
        return jsonError(409, result.error.message);
      case "EXTRACTION_FAILED":
        return jsonError(502, result.error.message);
      default:
        return jsonError(500, "An unexpected error occurred.");
    }
  }

  return NextResponse.json({ meeting: result.value });
}
