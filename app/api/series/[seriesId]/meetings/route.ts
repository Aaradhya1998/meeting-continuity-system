import { NextResponse } from "next/server";
import { z } from "zod";
import { addMeeting } from "@/lib/ingest";
import { requireSeriesAccess } from "@/lib/route-guard";
import { saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../../../_helpers";

const CreateMeetingBodySchema = z.object({
  title: z.string(),
  date: z.string(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "create_meeting");
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, CreateMeetingBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const added = addMeeting(guard.access.series, body.value);
  if (!added.ok) {
    return jsonError(400, added.error.message);
  }

  const saved = await saveSeries(added.value.series);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ meeting: added.value.meeting }, { status: 201 });
}
