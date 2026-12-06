import { NextResponse } from "next/server";
import { z } from "zod";
import { createSeries } from "@/lib/ingest";
import { listSeries, saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../_helpers";

const CreateSeriesBodySchema = z.object({
  name: z.string(),
});

export async function GET() {
  const result = await listSeries();
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  const summaries = result.value.map((series) => ({
    id: series.id,
    name: series.name,
    meetingCount: series.meetings.length,
  }));

  return NextResponse.json({ series: summaries });
}

export async function POST(request: Request) {
  const body = await parseBody(request, CreateSeriesBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const created = createSeries(body.value.name);
  if (!created.ok) {
    return jsonError(400, created.error.message);
  }

  const saved = await saveSeries(created.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ series: saved.value }, { status: 201 });
}
