import { NextResponse } from "next/server";
import { z } from "zod";
import { setItemStatus } from "@/lib/carry";
import { ItemStatusSchema } from "@/lib/schema";
import { getSeries, saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../../_helpers";

const UpdateItemStatusBodySchema = z.object({
  status: ItemStatusSchema,
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ seriesId: string; itemId: string }> }
) {
  const { seriesId, itemId } = await context.params;
  const seriesIdError = validateIdParam(seriesId, "series ID");
  if (seriesIdError) {
    return seriesIdError;
  }
  const itemIdError = validateIdParam(itemId, "item ID");
  if (itemIdError) {
    return itemIdError;
  }

  const body = await parseBody(request, UpdateItemStatusBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const updated = setItemStatus(seriesResult.value, itemId, body.value.status);
  if (!updated.ok) {
    return jsonError(404, updated.error.message);
  }

  const saved = await saveSeries(updated.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ ok: true, status: body.value.status });
}
