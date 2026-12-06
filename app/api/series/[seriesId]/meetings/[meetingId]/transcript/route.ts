import { NextResponse } from "next/server";
import { z } from "zod";
import { attachTranscript } from "@/lib/ingest";
import { requireSeriesAccess } from "@/lib/route-guard";
import { CONFLICT_ERROR_MESSAGE, timestampsDiffer } from "@/lib/store-json";
import { saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
} from "../../../../../_helpers";

const AttachTranscriptBodySchema = z.object({
  text: z.string(),
  updatedAt: z.string().optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ seriesId: string; meetingId: string }> }
) {
  const { seriesId, meetingId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "save_transcript", [
    { id: meetingId, label: "meeting ID" },
  ]);
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, AttachTranscriptBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const existingMeeting = guard.access.series.meetings.find(
    (m) => m.id === meetingId
  );
  if (
    body.value.updatedAt !== undefined &&
    existingMeeting?.updatedAt &&
    timestampsDiffer(existingMeeting.updatedAt, body.value.updatedAt)
  ) {
    return jsonError(409, CONFLICT_ERROR_MESSAGE);
  }

  const attached = attachTranscript(
    guard.access.series,
    meetingId,
    body.value.text
  );
  if (!attached.ok) {
    if (attached.error.code === "MEETING_NOT_FOUND") {
      return jsonError(404, attached.error.message);
    }
    if (attached.error.code === "TRANSCRIPT_TOO_LARGE") {
      return jsonError(413, attached.error.message);
    }
    return jsonError(400, attached.error.message);
  }

  const saved = await saveSeries(
    attached.value.series,
    undefined,
    guard.access.series.updatedAt
  );
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  const savedMeeting =
    saved.value.meetings.find((m) => m.id === meetingId) ??
    attached.value.meeting;
  return NextResponse.json({ meeting: savedMeeting });
}
