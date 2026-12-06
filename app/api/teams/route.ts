import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { teamRoleFor } from "@/lib/access";
import { getSessionEmail } from "@/lib/auth";
import { listTeams, saveTeam } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../_helpers";

const CreateTeamBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export async function GET() {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const result = await listTeams();
  if (!result.ok) {
    return storeErrorResponse(result.error);
  }

  const teams = result.value
    .filter((team) => teamRoleFor(team, email) !== null)
    .map((team) => ({
      id: team.id,
      name: team.name,
      memberCount: team.members.length,
      role: teamRoleFor(team, email),
    }));

  return NextResponse.json({ teams });
}

export async function POST(request: Request) {
  const email = await getSessionEmail();
  if (!email) {
    return jsonError(401, "Authentication required.");
  }

  const body = await parseBody(request, CreateTeamBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const saved = await saveTeam({
    id: randomUUID(),
    name: body.value.name,
    members: [{ email, role: "organizer" }],
  });

  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ team: saved.value }, { status: 201 });
}
