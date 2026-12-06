import { NextResponse } from "next/server";
import { z } from "zod";
import { addMeeting } from "@/lib/ingest";
import { getSeries, saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../_helpers";

const CreateMeetingBodySchema = z.object({
  title: z.string(),
  date: z.string(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const body = await parseBody(request, CreateMeetingBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const added = addMeeting(seriesResult.value, body.value);
  if (!added.ok) {
    return jsonError(400, added.error.message);
  }

  const saved = await saveSeries(added.value.series);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ meeting: added.value.meeting }, { status: 201 });
}
