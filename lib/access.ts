import type { MemberRole, Series } from "./schema";

export type Role = MemberRole;

export type Action =
  | "view"
  | "mark_done"
  | "create_meeting"
  | "save_transcript"
  | "extract"
  | "confirm_reconcile"
  | "manage_members"
  | "create_series";

const ROLE_ACTIONS: Record<Role, ReadonlySet<Action>> = {
  viewer: new Set<Action>(["view"]),
  member: new Set<Action>(["view", "mark_done"]),
  secretary: new Set<Action>([
    "view",
    "mark_done",
    "create_meeting",
    "save_transcript",
    "extract",
    "confirm_reconcile",
  ]),
  organizer: new Set<Action>([
    "view",
    "mark_done",
    "create_meeting",
    "save_transcript",
    "extract",
    "confirm_reconcile",
    "manage_members",
    "create_series",
  ]),
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role]?.has(action) ?? false;
}

export function roleFor(series: Series, email: string): Role | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !series.members) {
    return null;
  }

  const found = series.members.find(
    (member) => member.email.trim().toLowerCase() === normalized
  );
  return found ? found.role : null;
}

export type MemberUpdateResult =
  | { ok: true; value: Series }
  | { ok: false; error: string };

export function upsertSeriesMember(
  series: Series,
  email: string,
  role: Role
): MemberUpdateResult {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: "Email is required." };
  }

  const currentMembers = series.members ?? [];
  const existing = currentMembers.find(
    (m) => m.email.trim().toLowerCase() === normalized
  );

  // Prevent demoting the last organizer.
  if (existing && existing.role === "organizer" && role !== "organizer") {
    const organizerCount = currentMembers.filter(
      (m) => m.role === "organizer"
    ).length;
    if (organizerCount <= 1) {
      return {
        ok: false,
        error: "Cannot remove or demote the last organizer.",
      };
    }
  }

  const nextMembers = existing
    ? currentMembers.map((m) =>
        m.email.trim().toLowerCase() === normalized
          ? { email: normalized, role }
          : m
      )
    : [...currentMembers, { email: normalized, role }];

  return {
    ok: true,
    value: {
      ...series,
      members: nextMembers,
    },
  };
}
