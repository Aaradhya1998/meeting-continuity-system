import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/auth";
import { jsonError, validateIdParam } from "../../../../_helpers";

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

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const meeting = access.series.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    return jsonError(404, `Meeting "${meetingId}" was not found.`);
  }

  return NextResponse.json({ meeting });
}
