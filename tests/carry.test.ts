import { describe, expect, it } from "vitest";
import {
  buildAgenda,
  buildCompleted,
  markDone,
  matchItem,
  normalizeForMatch,
  similarity,
} from "../lib/carry";
import type { Item, Series } from "../lib/schema";

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    type: "action",
    text: "Update the onboarding documentation for new hires",
    owner: "Alice",
    sourceLines: [1],
    linkStatus: "verified",
    flags: [],
    status: "open",
    firstSeenMeetingId: "m-1",
    ...overrides,
  };
}

describe("normalizeForMatch", () => {
  it("lowercases, strips punctuation, and drops stopwords", () => {
    const normalized = normalizeForMatch(
      "The team will update the onboarding doc, and share it!"
    );
    expect(normalized).toBe("team will update onboarding doc share");
  });
});

describe("similarity", () => {
  it("scores just above and just below the 0.6 threshold", () => {
    // Shorter has 5 significant words: 3/5 = 0.6, 2/5 = 0.4
    const base = "alpha bravo charlie delta echo";
    expect(similarity("alpha bravo charlie foxtrot golf", base)).toBe(0.6);
    expect(similarity("alpha bravo foxtrot golf hotel", base)).toBe(0.4);
  });
});

describe("matchItem", () => {
  it("returns match for same owner and similar text", () => {
    const open = [
      makeItem({
        id: "open-1",
        owner: "Alice",
        text: "Update onboarding documentation for new engineers",
      }),
    ];
    const result = matchItem(
      {
        owner: "alice",
        text: "Update onboarding documentation for new hires",
      },
      open
    );
    expect(result.kind).toBe("match");
    if (result.kind === "match") {
      expect(result.item.id).toBe("open-1");
    }
  });

  it("returns none when owner differs", () => {
    const open = [makeItem({ owner: "Alice" })];
    const result = matchItem(
      {
        owner: "Bob",
        text: "Update the onboarding documentation for new hires",
      },
      open
    );
    expect(result).toEqual({ kind: "none" });
  });

  it("returns ambiguous when two or more candidates qualify", () => {
    const open = [
      makeItem({
        id: "open-1",
        owner: "Alice",
        text: "Update onboarding documentation",
      }),
      makeItem({
        id: "open-2",
        owner: "Alice",
        text: "Update onboarding documentation steps",
      }),
    ];
    const result = matchItem(
      {
        owner: "Alice",
        text: "Update onboarding documentation",
      },
      open
    );
    expect(result.kind).toBe("ambiguous");
    if (result.kind === "ambiguous") {
      expect(result.candidates).toHaveLength(2);
    }
  });
});

describe("buildAgenda", () => {
  it("carries open actions/deferred sorted oldest first, excludes done, and includes unowned", () => {
    const series: Series = {
      id: "series-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-2",
          date: "2026-11-08",
          title: "Meeting 2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "item-new-unowned",
              type: "action",
              text: "Check staging deployment logs",
              owner: undefined,
              flags: ["needs_owner"],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
        {
          id: "m-1",
          date: "2026-11-01",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "item-old-open",
              type: "action",
              text: "Draft Q4 roadmap",
              owner: "Alice",
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "item-old-done",
              type: "action",
              text: "Send kickoff notes",
              owner: "Bob",
              status: "done",
              firstSeenMeetingId: "m-1",
            }),
          ],
        },
      ],
    };

    const agenda = buildAgenda(series);
    expect(agenda).toHaveLength(2);
    expect(agenda[0].id).toBe("item-old-open");
    expect(agenda[0].ageDays).toBe(7);
    expect(agenda[0].flags).toContain("carried");

    expect(agenda[1].id).toBe("item-new-unowned");
    expect(agenda[1].owner).toBeNull();
    expect(agenda[1].ageDays).toBe(0);
    expect(agenda[1].flags).not.toContain("carried");
  });
});

describe("markDone", () => {
  it("sets item status to done and returns error for unknown ID", () => {
    const series: Series = {
      id: "series-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-01",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [makeItem({ id: "item-1", status: "open" })],
        },
      ],
    };

    const updated = markDone(series, "item-1");
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.value.meetings[0].items[0].status).toBe("done");
    }

    const missing = markDone(series, "non-existent");
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("ITEM_NOT_FOUND");
    }
  });
});

describe("buildCompleted", () => {
  it("returns only done actions and deferred items sorted newest meeting first", () => {
    const series: Series = {
      id: "series-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-01",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "done-action-old",
              type: "action",
              text: "Old done action",
              owner: "Alice",
              status: "done",
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "open-action",
              type: "action",
              text: "Still open",
              status: "open",
              firstSeenMeetingId: "m-1",
            }),
          ],
        },
        {
          id: "m-2",
          date: "2026-11-08",
          title: "Meeting 2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "done-deferred-new",
              type: "deferred",
              text: "New done deferred",
              owner: undefined,
              status: "done",
              firstSeenMeetingId: "m-2",
            }),
            makeItem({
              id: "done-decision",
              type: "decision",
              text: "Decided something",
              status: "done",
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const completed = buildCompleted(series);
    expect(completed).toHaveLength(2);
    expect(completed[0].id).toBe("done-deferred-new");
    expect(completed[0].owner).toBeNull();
    expect(completed[1].id).toBe("done-action-old");
    expect(completed[1].owner).toBe("Alice");
  });
});
