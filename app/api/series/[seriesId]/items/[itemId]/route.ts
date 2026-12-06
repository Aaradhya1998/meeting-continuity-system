import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { setItemStatus } from "@/lib/carry";
import { ItemStatusSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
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

  const access = await requireAccess(seriesId, "mark_done");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, UpdateItemStatusBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const updated = setItemStatus(access.series, itemId, body.value.status);
  if (!updated.ok) {
    return jsonError(404, updated.error.message);
  }

  const saved = await saveSeries(updated.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ ok: true, status: body.value.status });
}
