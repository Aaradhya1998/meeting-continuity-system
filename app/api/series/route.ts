import { NextResponse } from "next/server";
import { z } from "zod";
import { roleFor } from "@/lib/access";
import { getSessionEmail } from "@/lib/auth";
import { createSeries } from "@/lib/ingest";
import { listSeries, saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../_helpers";

const CreateSeriesBodySchema = z.object({
  name: z.string(),
});

export async function GET() {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const result = await listSeries();
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  const summaries = result.value
    .filter((series) => roleFor(series, email) !== null)
    .map((series) => ({
      id: series.id,
      name: series.name,
      meetingCount: series.meetings.length,
    }));

  return NextResponse.json({ series: summaries });
}

export async function POST(request: Request) {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const body = await parseBody(request, CreateSeriesBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const created = createSeries(body.value.name);
  if (!created.ok) {
    return jsonError(400, created.error.message);
  }

  const withOrganizer = {
    ...created.value,
    members: [{ email, role: "organizer" as const }],
  };

  const saved = await saveSeries(withOrganizer);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ series: saved.value }, { status: 201 });
}
