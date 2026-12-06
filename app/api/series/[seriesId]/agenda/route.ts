import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/auth";
import { buildAgenda } from "@/lib/carry";
import { jsonError, validateIdParam } from "../../../_helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const agenda = buildAgenda(access.series);
  return NextResponse.json({ agenda });
}
