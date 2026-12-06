import { NextResponse } from "next/server";
import { buildAgenda } from "@/lib/carry";
import { requireSeriesAccess } from "@/lib/route-guard";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "view");
  if (!guard.ok) {
    return guard.response;
  }

  const agenda = buildAgenda(guard.access.series);
  return NextResponse.json({ agenda });
}
