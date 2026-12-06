import { NextResponse } from "next/server";
import { getSeries } from "@/lib/store";
import { storeErrorResponse, validateIdParam } from "../../_helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const result = await getSeries(seriesId);
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  return NextResponse.json({ series: result.value });
}
