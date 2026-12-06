import { NextResponse } from "next/server";
import type { Action } from "@/lib/access";
import {
  requireAccess,
  requireTeamAccess,
  type AccessResult,
  type TeamAccessResult,
} from "@/lib/auth";
import { isValidId } from "@/lib/ids";

function invalidIdResponse(label: string): NextResponse {
  return NextResponse.json({ error: `Invalid ${label}.` }, { status: 400 });
}

/**
 * Validates route ID params (400) and enforces series auth in strict order:
 * 401 when signed out, 404 for missing series or non-members (to avoid ID
 * enumeration), and 403 when the member's effective role lacks `action`.
 */
export async function requireSeriesAccess(
  seriesId: string,
  action: Action,
  extraIds: Array<{ id: string; label: string }> = []
): Promise<
  | { ok: true; access: Extract<AccessResult, { ok: true }> }
  | { ok: false; response: NextResponse }
> {
  if (!isValidId(seriesId)) {
    return { ok: false, response: invalidIdResponse("series ID") };
  }
  for (const extra of extraIds) {
    if (!isValidId(extra.id)) {
      return { ok: false, response: invalidIdResponse(extra.label) };
    }
  }

  const access = await requireAccess(seriesId, action);
  if (!access.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: access.error },
        { status: access.status }
      ),
    };
  }

  return { ok: true, access };
}

/**
 * Validates `teamId` (400) and enforces team auth in strict order:
 * 401 when signed out, 404 for missing team or non-members, and 403 when
 * organizer permissions are required but absent.
 */
export async function requireTeamRouteAccess(
  teamId: string,
  requireOrganizer: boolean
): Promise<
  | { ok: true; access: Extract<TeamAccessResult, { ok: true }> }
  | { ok: false; response: NextResponse }
> {
  if (!isValidId(teamId)) {
    return { ok: false, response: invalidIdResponse("team ID") };
  }

  const access = await requireTeamAccess(teamId, requireOrganizer);
  if (!access.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: access.error },
        { status: access.status }
      ),
    };
  }

  return { ok: true, access };
}
