import { NextResponse } from "next/server";
import { buildBrief } from "@/lib/brief";
import { requireSeriesAccess } from "@/lib/route-guard";
import { jsonError } from "../../../_helpers";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "view");
  if (!guard.ok) {
    return guard.response;
  }

  const asOf = new URL(request.url).searchParams.get("asOf");
  if (asOf !== null && !DATE_REGEX.test(asOf)) {
    return jsonError(400, "Query parameter asOf must be in YYYY-MM-DD format.");
  }

  const brief = buildBrief(guard.access.series, asOf ?? undefined);
  return NextResponse.json({ brief });
}
