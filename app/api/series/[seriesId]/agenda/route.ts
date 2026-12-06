import { NextResponse } from "next/server";
import { buildAgenda } from "@/lib/carry";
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

  const agenda = buildAgenda(seriesResult.value);
  return NextResponse.json({ agenda });
}
