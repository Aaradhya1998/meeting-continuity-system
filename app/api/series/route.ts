import { NextResponse } from "next/server";
import { z } from "zod";
import { describeSeriesAccess } from "@/lib/access";
import { getSessionEmail } from "@/lib/auth";
import { createSeries } from "@/lib/ingest";
import { listSeries, listTeams, saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../_helpers";

const CreateSeriesBodySchema = z.object({
  name: z.string(),
});

export async function GET() {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const result = await listSeries();
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  const teamsResult = await listTeams();
  if (!teamsResult.ok) {
    return storeErrorResponse(teamsResult.error);
  }
  const teams = teamsResult.value;

  const summaries = result.value
    .map((series) => {
      const access = describeSeriesAccess(series, teams, email);
      if (!access) return null;
      return {
        id: series.id,
        name: series.name,
        meetingCount: series.meetings.length,
        role: access.role,
        viaTeams: access.directRole === null ? access.viaTeamNames : [],
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return NextResponse.json({ series: summaries });
}

export async function POST(request: Request) {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const body = await parseBody(request, CreateSeriesBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const created = createSeries(body.value.name);
  if (!created.ok) {
    return jsonError(400, created.error.message);
  }

  const withOrganizer = {
    ...created.value,
    members: [{ email, role: "organizer" as const }],
  };

  const saved = await saveSeries(withOrganizer);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ series: saved.value }, { status: 201 });
}
