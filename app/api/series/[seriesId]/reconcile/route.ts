import { NextResponse } from "next/server";
import { findReversals, findSuggestedClosures } from "@/lib/reconcile";
import { requireSeriesAccess } from "@/lib/route-guard";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "view");
  if (!guard.ok) {
    return guard.response;
  }

  const reversals = findReversals(guard.access.series);
  const closures = findSuggestedClosures(guard.access.series);

  return NextResponse.json({
    reversals: reversals.ok ? reversals.value : [],
    suggestedClosures: closures.ok ? closures.value : [],
  });
}
