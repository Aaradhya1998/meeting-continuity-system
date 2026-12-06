import { NextResponse } from "next/server";
import { z } from "zod";
import { upsertTeamMember } from "@/lib/access";
import { requireTeamAccess } from "@/lib/auth";
import { inviteOrFindUser } from "@/lib/auth-admin";
import { MemberRoleSchema } from "@/lib/schema";
import { saveTeam } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../_helpers";

const UpsertTeamMemberSchema = z.object({
  email: z.string().trim().email(),
  role: MemberRoleSchema,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  const { teamId } = await context.params;
  const idError = validateIdParam(teamId, "team ID");
  if (idError) {
    return idError;
  }

  const access = await requireTeamAccess(teamId, true);
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, UpsertTeamMemberSchema);
  if (!body.ok) {
    return body.response;
  }

  const normalizedEmail = body.value.email.toLowerCase();
  const updated = upsertTeamMember(
    access.team,
    normalizedEmail,
    body.value.role
  );
  if (!updated.ok) {
    return jsonError(409, updated.error);
  }

  const redirectTo = new URL(
    "/auth/callback?next=/set-password",
    request.url
  ).toString();
  const invite = await inviteOrFindUser(normalizedEmail, redirectTo);
  if (!invite.ok) {
    return jsonError(500, "Could not add team member. Please try again.");
  }

  const saved = await saveTeam(updated.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({
    members: saved.value.members,
    created: invite.created,
  });
}
