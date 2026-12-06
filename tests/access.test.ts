import { describe, expect, it } from "vitest";
import {
  can,
  effectiveRole,
  roleFor,
  rolesRank,
  type Action,
  type Role,
} from "../lib/access";
import type { Series, Team } from "../lib/schema";

const ALL_ACTIONS: Action[] = [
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
];

const EXPECTED: Record<Role, Action[]> = {
  viewer: ["view"],
  member: ["view", "mark_done"],
  secretary: [
    "view",
    "mark_done",
    "create_meeting",
    "save_transcript",
    "extract",
    "confirm_reconcile",
    "use_ai",
  ],
  organizer: ALL_ACTIONS,
};

describe("can", () => {
  it("enforces the exact permission matrix for every role and action", () => {
    for (const role of Object.keys(EXPECTED) as Role[]) {
      const allowed = new Set(EXPECTED[role]);
      for (const action of ALL_ACTIONS) {
        expect(can(role, action)).toBe(allowed.has(action));
      }
    }
  });
});

describe("rolesRank", () => {
  it("orders roles from viewer to organizer", () => {
    expect(rolesRank("viewer")).toBeLessThan(rolesRank("member"));
    expect(rolesRank("member")).toBeLessThan(rolesRank("secretary"));
    expect(rolesRank("secretary")).toBeLessThan(rolesRank("organizer"));
  });
});

describe("roleFor", () => {
  const series: Series = {
    id: "s-1",
    name: "Product Weekly",
    meetings: [],
    members: [
      { email: "alice@example.com", role: "organizer" },
      { email: "bob@example.com", role: "secretary" },
    ],
  };

  it("matches mixed-case emails case-insensitively", () => {
    expect(roleFor(series, "Alice@Example.com")).toBe("organizer");
    expect(roleFor(series, "  BOB@EXAMPLE.COM ")).toBe("secretary");
  });

  it("returns null for an unknown email", () => {
    expect(roleFor(series, "charlie@example.com")).toBeNull();
  });
});

describe("effectiveRole", () => {
  const teams: Team[] = [
    {
      id: "team-tech",
      name: "Tech",
      members: [
        { email: "dev@example.com", role: "member" },
        { email: "lead@example.com", role: "organizer" },
      ],
    },
    {
      id: "team-mgmt",
      name: "Management",
      members: [{ email: "ceo@example.com", role: "organizer" }],
    },
  ];

  const series: Series = {
    id: "s-tech",
    name: "Tech Weekly",
    meetings: [],
    members: [
      { email: "direct@example.com", role: "viewer" },
      { email: "lead@example.com", role: "member" },
    ],
    teamLinks: [{ teamId: "team-tech", role: "secretary" }],
  };

  it("returns direct role when only direct membership exists", () => {
    expect(effectiveRole(series, teams, "direct@example.com")).toBe("viewer");
  });

  it("returns linked team role when only team membership exists", () => {
    expect(effectiveRole(series, teams, "dev@example.com")).toBe("secretary");
  });

  it("returns the higher role when both direct and team memberships exist", () => {
    // lead has direct=member, linked team=secretary -> secretary wins
    expect(effectiveRole(series, teams, "lead@example.com")).toBe("secretary");
  });

  it("returns null when user is in an unlinked team or not in any linked team", () => {
    expect(effectiveRole(series, teams, "ceo@example.com")).toBeNull();
    expect(effectiveRole(series, teams, "outsider@example.com")).toBeNull();
  });

  it("handles mixed-case emails", () => {
    expect(effectiveRole(series, teams, "DEV@Example.COM")).toBe("secretary");
  });
});
