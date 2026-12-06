import { NextResponse } from "next/server";
import { z } from "zod";
import { linkTeamToSeries } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { IdSchema, MemberRoleSchema } from "@/lib/schema";
import { getTeam, saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../_helpers";

const LinkTeamBodySchema = z.object({
  teamId: IdSchema,
  role: MemberRoleSchema,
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

  const access = await requireAccess(seriesId, "link_team");
  if (!access.ok) {
    return jsonError(access.status, access.error);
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
    access.series,
    body.value.teamId,
    body.value.role
  );
  const saved = await saveSeries(updated);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ teamLinks: saved.value.teamLinks ?? [] });
}
