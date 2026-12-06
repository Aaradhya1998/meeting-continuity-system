import { describe, expect, it } from "vitest";
import { can, roleFor, type Action, type Role } from "../lib/access";
import type { Series } from "../lib/schema";

const ALL_ACTIONS: Action[] = [
  "view",
  "mark_done",
  "create_meeting",
  "save_transcript",
  "extract",
  "confirm_reconcile",
  "manage_members",
  "create_series",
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
