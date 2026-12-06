import { NextResponse } from "next/server";
import { z } from "zod";
import { attachTranscript } from "@/lib/ingest";
import { getSeries, saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../../../_helpers";

const AttachTranscriptBodySchema = z.object({
  text: z.string(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ seriesId: string; meetingId: string }> }
) {
  const { seriesId, meetingId } = await context.params;
  const seriesIdError = validateIdParam(seriesId, "series ID");
  if (seriesIdError) {
    return seriesIdError;
  }
  const meetingIdError = validateIdParam(meetingId, "meeting ID");
  if (meetingIdError) {
    return meetingIdError;
  }

  const body = await parseBody(request, AttachTranscriptBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const attached = attachTranscript(
    seriesResult.value,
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

  const saved = await saveSeries(attached.value.series);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ meeting: attached.value.meeting });
}
