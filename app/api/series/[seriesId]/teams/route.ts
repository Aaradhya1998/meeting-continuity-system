import { NextResponse } from "next/server";
import { z } from "zod";
import { linkTeamToSeries } from "@/lib/access";
import { requireSeriesAccess } from "@/lib/route-guard";
import { IdSchema, MemberRoleSchema } from "@/lib/schema";
import { getTeam, saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../../../_helpers";

const LinkTeamBodySchema = z.object({
  teamId: IdSchema,
  role: MemberRoleSchema,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "link_team");
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, LinkTeamBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const teamResult = await getTeam(body.value.teamId);
  if (!teamResult.ok) {
    if (teamResult.error.code === "INVALID_ID") {
      return jsonError(400, teamResult.error.message);
    }
    if (teamResult.error.code === "NOT_FOUND") {
      return jsonError(404, teamResult.error.message);
    }
    return storeErrorResponse(teamResult.error);
  }

  const updated = linkTeamToSeries(
    guard.access.series,
    body.value.teamId,
    body.value.role
  );
  const saved = await saveSeries(updated);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ teamLinks: saved.value.teamLinks ?? [] });
}
