import { NextResponse } from "next/server";
import { unlinkTeamFromSeries } from "@/lib/access";
import { requireSeriesAccess } from "@/lib/route-guard";
import { saveSeries } from "@/lib/store";
import { storeErrorResponse } from "../../../../_helpers";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ seriesId: string; teamId: string }> }
) {
  const { seriesId, teamId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "link_team", [
    { id: teamId, label: "team ID" },
  ]);
  if (!guard.ok) {
    return guard.response;
  }

  const updated = unlinkTeamFromSeries(guard.access.series, teamId);
  const saved = await saveSeries(updated);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ teamLinks: saved.value.teamLinks ?? [] });
}
