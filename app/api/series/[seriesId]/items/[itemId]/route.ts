import { NextResponse } from "next/server";
import { z } from "zod";
import { setItemStatus } from "@/lib/carry";
import { requireSeriesAccess } from "@/lib/route-guard";
import { ItemStatusSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../../../../_helpers";

const UpdateItemStatusBodySchema = z.object({
  status: ItemStatusSchema,
  updatedAt: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ seriesId: string; itemId: string }> }
) {
  const { seriesId, itemId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "mark_done", [
    { id: itemId, label: "item ID" },
  ]);
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, UpdateItemStatusBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const updated = setItemStatus(guard.access.series, itemId, body.value.status);
  if (!updated.ok) {
    return jsonError(404, updated.error.message);
  }

  const saved = await saveSeries(
    updated.value,
    undefined,
    body.value.updatedAt
  );
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({
    ok: true,
    status: body.value.status,
    updatedAt: saved.value.updatedAt,
  });
}
