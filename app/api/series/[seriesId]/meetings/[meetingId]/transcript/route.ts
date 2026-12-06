import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { attachTranscript } from "@/lib/ingest";
import { saveSeries } from "@/lib/store";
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

  const access = await requireAccess(seriesId, "save_transcript");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, AttachTranscriptBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const attached = attachTranscript(access.series, meetingId, body.value.text);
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
