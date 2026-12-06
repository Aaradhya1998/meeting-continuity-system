import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess } from "@/lib/auth";
import { IdSchema } from "@/lib/schema";
import { applyReconciliationToStore } from "@/lib/store";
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

  const result = await applyReconciliationToStore(seriesId, body.value);
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  return NextResponse.json({ ok: true, series: result.value });
}
