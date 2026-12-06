import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { applyReconciliation } from "@/lib/reconcile";
import { IdSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../../_helpers";

const ConfirmReconcileBodySchema = z.object({
  kind: z.enum(["reversal", "closure"]),
  itemId: IdSchema,
  byItemId: IdSchema.optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const access = await requireAccess(seriesId, "confirm_reconcile");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, ConfirmReconcileBodySchema);
  if (!body.ok) {
    return body.response;
  }

  if (body.value.kind === "reversal" && !body.value.byItemId) {
    return jsonError(400, "byItemId is required for reversal confirmation.");
  }

  const applied = applyReconciliation(access.series, body.value);
  if (!applied.ok) {
    const status = applied.error.code === "ITEM_NOT_FOUND" ? 404 : 400;
    return jsonError(status, applied.error.message);
  }

  const result = await saveSeries(applied.value);
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  return NextResponse.json({ ok: true, series: result.value });
}
