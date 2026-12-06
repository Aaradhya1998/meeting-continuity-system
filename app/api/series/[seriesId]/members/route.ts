import { NextResponse } from "next/server";
import { z } from "zod";
import { upsertSeriesMember } from "@/lib/access";
import { inviteOrFindUser } from "@/lib/auth-admin";
import { requireSeriesAccess } from "@/lib/route-guard";
import { MemberRoleSchema } from "@/lib/schema";
import { saveSeries } from "@/lib/store";
import { jsonError, parseBody, storeErrorResponse } from "../../../_helpers";

const UpsertMemberBodySchema = z.object({
  email: z.string().trim().email(),
  role: MemberRoleSchema,
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "manage_members");
  if (!guard.ok) {
    return guard.response;
  }

  return NextResponse.json({ members: guard.access.series.members ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const guard = await requireSeriesAccess(seriesId, "manage_members");
  if (!guard.ok) {
    return guard.response;
  }

  const body = await parseBody(request, UpsertMemberBodySchema);
  if (!body.ok) {
    return body.response;
  }

  const normalizedEmail = body.value.email.toLowerCase();
  const updated = upsertSeriesMember(
    guard.access.series,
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
