import { NextResponse } from "next/server";
import { z } from "zod";
import { attachTranscript } from "@/lib/ingest";
import { requireSeriesAccess } from "@/lib/route-guard";
import { saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
} from "../../../../../_helpers";

const AttachTranscriptBodySchema = z.object({
  text: z.string(),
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

  const saved = await saveSeries(attached.value.series);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ meeting: attached.value.meeting });
}
