import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { addMeeting } from "@/lib/ingest";
import { saveSeries } from "@/lib/store";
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

  const access = await requireAccess(seriesId, "create_meeting");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, CreateMeetingBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const added = addMeeting(access.series, body.value);
  if (!added.ok) {
    return jsonError(400, added.error.message);
  }

  const saved = await saveSeries(added.value.series);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ meeting: added.value.meeting }, { status: 201 });
}
