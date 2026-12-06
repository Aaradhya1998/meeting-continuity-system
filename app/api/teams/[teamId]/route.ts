import { NextResponse } from "next/server";
import { requireTeamRouteAccess } from "@/lib/route-guard";

export async function GET(
  _request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  const { teamId } = await context.params;
  const guard = await requireTeamRouteAccess(teamId, false);
  if (!guard.ok) {
    return guard.response;
  }

  return NextResponse.json({ team: guard.access.team });
}
