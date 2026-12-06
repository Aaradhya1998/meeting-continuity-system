import { NextResponse } from "next/server";
import { buildBrief } from "@/lib/brief";
import { getSeries } from "@/lib/store";
import { jsonError, storeErrorResponse, validateIdParam } from "../../../_helpers";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const asOf = new URL(request.url).searchParams.get("asOf");
  if (asOf !== null && !DATE_REGEX.test(asOf)) {
    return jsonError(400, "Query parameter asOf must be in YYYY-MM-DD format.");
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const brief = buildBrief(seriesResult.value, asOf ?? undefined);
  return NextResponse.json({ brief });
}
