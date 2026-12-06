import { NextResponse } from "next/server";
import { z } from "zod";
import { upsertSeriesMember } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import { inviteOrFindUser } from "@/lib/auth-admin";
import { MemberRoleSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
import {
  jsonError,
  parseBody,
  storeErrorResponse,
  validateIdParam,
} from "../../../_helpers";

const UpsertMemberBodySchema = z.object({
  email: z.string().trim().email(),
  role: MemberRoleSchema,
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const access = await requireAccess(seriesId, "manage_members");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  return NextResponse.json({ members: access.series.members ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const access = await requireAccess(seriesId, "manage_members");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

  const body = await parseBody(request, UpsertMemberBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const normalizedEmail = body.value.email.toLowerCase();
  const updated = upsertSeriesMember(
    access.series,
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
    return jsonError(500, "Could not add member. Please try again.");
  }

  const saved = await saveSeries(updated.value);
  if (!saved.ok) {
    return storeErrorResponse(saved.error);
  }

  return NextResponse.json({
    members: saved.value.members ?? [],
    created: invite.created,
  });
}
