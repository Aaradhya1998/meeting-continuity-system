import { NextResponse } from "next/server";
import { z } from "zod";
import { applyReconciliation } from "@/lib/reconcile";
import { requireSeriesAccess } from "@/lib/route-guard";
import { IdSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../../../../_helpers";

const ConfirmReconcileBodySchema = z.object({
  kind: z.enum(["reversal", "closure"]),
  itemId: IdSchema,
  byItemId: IdSchema.optional(),
  updatedAt: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "confirm_reconcile");
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, ConfirmReconcileBodySchema);
  if (!body.ok) {
    return body.response;
  }

  if (body.value.kind === "reversal" && !body.value.byItemId) {
    return jsonError(400, "byItemId is required for reversal confirmation.");
  }

  const applied = applyReconciliation(guard.access.series, body.value);
  if (!applied.ok) {
    const status = applied.error.code === "ITEM_NOT_FOUND" ? 404 : 400;
    return jsonError(status, applied.error.message);
  }

  const result = await saveSeries(
    applied.value,
    undefined,
    body.value.updatedAt
  );
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  return NextResponse.json({ ok: true, series: result.value });
}
