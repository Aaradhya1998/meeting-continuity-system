import type { MemberRole, Series, Team } from "./schema";

export type Role = MemberRole;

export type Action =
  | "view"
  | "mark_done"
  | "create_meeting"
  | "save_transcript"
  | "extract"
  | "confirm_reconcile"
  | "manage_members"
  | "create_series"
  | "link_team"
  | "use_ai";

const ROLE_RANK: Record<Role, number> = {
  viewer: 1,
  member: 2,
  secretary: 3,
  organizer: 4,
};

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
    "use_ai",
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
    "link_team",
    "use_ai",
  ]),
};

export function rolesRank(role: Role): number {
  return ROLE_RANK[role] ?? 0;
}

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

export function teamRoleFor(team: Team, email: string): Role | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const found = team.members.find(
    (member) => member.email.trim().toLowerCase() === normalized
  );
  return found ? found.role : null;
}

export function effectiveRole(
  series: Series,
  teams: Team[],
  email: string
): Role | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  let best: Role | null = roleFor(series, normalized);
  const teamById = new Map(teams.map((t) => [t.id, t]));

  for (const link of series.teamLinks ?? []) {
    const team = teamById.get(link.teamId);
    if (!team) {
      continue;
    }
    const isMember = team.members.some(
      (m) => m.email.trim().toLowerCase() === normalized
    );
    if (!isMember) {
      continue;
    }
    if (best === null || rolesRank(link.role) > rolesRank(best)) {
      best = link.role;
    }
  }

  return best;
}

export function describeSeriesAccess(
  series: Series,
  teams: Team[],
  email: string
): { role: Role; directRole: Role | null; viaTeamNames: string[] } | null {
  const role = effectiveRole(series, teams, email);
  if (!role) {
    return null;
  }

  const normalized = email.trim().toLowerCase();
  const directRole = roleFor(series, normalized);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const viaTeamNames: string[] = [];

  for (const link of series.teamLinks ?? []) {
    const team = teamById.get(link.teamId);
    if (!team) continue;
    const isMember = team.members.some(
      (m) => m.email.trim().toLowerCase() === normalized
    );
    if (isMember) {
      viaTeamNames.push(team.name);
    }
  }

  return { role, directRole, viaTeamNames };
}

export type MemberUpdateResult<T = Series> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function upsertSeriesMember(
  series: Series,
  email: string,
  role: Role
): MemberUpdateResult<Series> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: "Email is required." };
  }

  const currentMembers = series.members ?? [];
  const existing = currentMembers.find(
    (m) => m.email.trim().toLowerCase() === normalized
  );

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

export function upsertTeamMember(
  team: Team,
  email: string,
  role: Role
): MemberUpdateResult<Team> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: "Email is required." };
  }

  const existing = team.members.find(
    (m) => m.email.trim().toLowerCase() === normalized
  );

  if (existing && existing.role === "organizer" && role !== "organizer") {
    const organizerCount = team.members.filter(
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
    ? team.members.map((m) =>
        m.email.trim().toLowerCase() === normalized
          ? { email: normalized, role }
          : m
      )
    : [...team.members, { email: normalized, role }];

  return {
    ok: true,
    value: {
      ...team,
      members: nextMembers,
    },
  };
}

export function removeTeamMember(
  team: Team,
  email: string
): MemberUpdateResult<Team> {
  const normalized = email.trim().toLowerCase();
  const existing = team.members.find(
    (m) => m.email.trim().toLowerCase() === normalized
  );

  if (!existing) {
    return { ok: false, error: "Member was not found in this team." };
  }

  if (existing.role === "organizer") {
    const organizerCount = team.members.filter(
      (m) => m.role === "organizer"
    ).length;
    if (organizerCount <= 1) {
      return {
        ok: false,
        error: "Cannot remove the last organizer.",
      };
    }
  }

  return {
    ok: true,
    value: {
      ...team,
      members: team.members.filter(
        (m) => m.email.trim().toLowerCase() !== normalized
      ),
    },
  };
}

export function linkTeamToSeries(
  series: Series,
  teamId: string,
  role: Role
): Series {
  const current = series.teamLinks ?? [];
  const existing = current.find((l) => l.teamId === teamId);
  const nextLinks = existing
    ? current.map((l) => (l.teamId === teamId ? { teamId, role } : l))
    : [...current, { teamId, role }];

  return {
    ...series,
    teamLinks: nextLinks,
  };
}

export function unlinkTeamFromSeries(series: Series, teamId: string): Series {
  return {
    ...series,
    teamLinks: (series.teamLinks ?? []).filter((l) => l.teamId !== teamId),
  };
}
