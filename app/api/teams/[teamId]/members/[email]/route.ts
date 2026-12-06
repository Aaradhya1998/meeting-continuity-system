import { NextResponse } from "next/server";
import { z } from "zod";
import { removeTeamMember } from "@/lib/access";
import { requireTeamAccess } from "@/lib/auth";
import { saveTeam } from "@/lib/store";
import {
  jsonError,
  storeErrorResponse,
  validateIdParam,
} from "../../../../_helpers";

const EmailParamSchema = z.string().trim().email();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ teamId: string; email: string }> }
) {
  const { teamId, email: rawEmail } = await context.params;
  const idError = validateIdParam(teamId, "team ID");
  if (idError) {
    return idError;
  }

  const access = await requireTeamAccess(teamId, true);
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  let decodedEmail: string;
  try {
    decodedEmail = decodeURIComponent(rawEmail);
  } catch {
    return jsonError(400, "Invalid email parameter.");
  }

  const parsedEmail = EmailParamSchema.safeParse(decodedEmail);
  if (!parsedEmail.success) {
    return jsonError(400, "Invalid email address.");
  }

  const updated = removeTeamMember(access.team, parsedEmail.data);
  if (!updated.ok) {
    if (updated.error.includes("last organizer")) {
      return jsonError(409, updated.error);
    }
    return jsonError(404, updated.error);
  }

  const saved = await saveTeam(updated.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({ members: saved.value.members });
}
