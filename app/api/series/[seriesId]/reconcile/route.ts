import { NextResponse } from "next/server";
import { findReversals, findSuggestedClosures } from "@/lib/reconcile";
import { getSeries } from "@/lib/store";
import { storeErrorResponse, validateIdParam } from "../../../_helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const reversals = findReversals(seriesResult.value);
  const closures = findSuggestedClosures(seriesResult.value);

  return NextResponse.json({
    reversals: reversals.ok ? reversals.value : [],
    suggestedClosures: closures.ok ? closures.value : [],
  });
}
