import { NextResponse } from "next/server";
import { requireSeriesAccess } from "@/lib/route-guard";
import { jsonError } from "../../../../_helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string; meetingId: string }> }
) {
  const { seriesId, meetingId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "view", [
    { id: meetingId, label: "meeting ID" },
  ]);
  if (!guard.ok) {
    return guard.response;
  }

  const meeting = guard.access.series.meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    return jsonError(404, `Meeting "${meetingId}" was not found.`);
  }

  return NextResponse.json({ meeting });
}
