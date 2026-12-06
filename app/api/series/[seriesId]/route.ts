import { NextResponse } from "next/server";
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

  return NextResponse.json({ series: guard.access.series });
}
