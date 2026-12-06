import { NextResponse } from "next/server";
import { requireTeamAccess } from "@/lib/auth";
import { jsonError, validateIdParam } from "../../_helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  const { teamId } = await context.params;
  const idError = validateIdParam(teamId, "team ID");
  if (idError) {
    return idError;
  }

  const access = await requireTeamAccess(teamId, false);
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  return NextResponse.json({ team: access.team });
}
