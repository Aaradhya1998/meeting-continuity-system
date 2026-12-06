import { NextResponse } from "next/server";
import { unlinkTeamFromSeries } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { saveSeries } from "@/lib/store";
import {
  jsonError,
  storeErrorResponse,
  validateIdParam,
} from "../../../../_helpers";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ seriesId: string; teamId: string }> }
) {
  const { seriesId, teamId } = await context.params;
  const seriesIdError = validateIdParam(seriesId, "series ID");
  if (seriesIdError) {
    return seriesIdError;
  }
  const teamIdError = validateIdParam(teamId, "team ID");
  if (teamIdError) {
    return teamIdError;
  }

  const access = await requireAccess(seriesId, "link_team");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const updated = unlinkTeamFromSeries(access.series, teamId);
  const saved = await saveSeries(updated);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ teamLinks: saved.value.teamLinks ?? [] });
}
