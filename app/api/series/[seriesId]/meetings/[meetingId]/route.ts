import { NextResponse } from "next/server";
import { getSeries } from "@/lib/store";
import {
  jsonError,
  storeErrorResponse,
  validateIdParam,
} from "../../../../_helpers";

export async function GET(
  _request: Request,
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

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const meeting = seriesResult.value.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    return jsonError(404, `Meeting "${meetingId}" was not found.`);
  }

  return NextResponse.json({ meeting });
}
