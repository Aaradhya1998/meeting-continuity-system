import { describe, expect, it } from "vitest";
import { buildBrief } from "../lib/brief";
import type { Item, Series } from "../lib/schema";

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    type: "action",
    text: "Update the onboarding documentation",
    owner: "Alice",
    sourceLines: [1],
    linkStatus: "verified",
    flags: [],
    status: "open",
    firstSeenMeetingId: "m-1",
    ...overrides,
  };
}

describe("buildBrief", () => {
  it("returns an empty brief with reason no_meetings when series has no meetings", () => {
    const emptySeries: Series = {
      id: "s-1",
      name: "Empty",
      meetings: [],
    };

    const brief = buildBrief(emptySeries);
    expect(brief).toEqual({
      asOfDate: null,
      reason: "no_meetings",
      recentDecisions: [],
      openActions: [],
      overdue: [],
      flagsToResolve: [],
    });
  });

  it("collects recentDecisions from the last two meetings newest first", () => {
    const series: Series = {
      id: "s-1",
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
              id: "dec-1",
              type: "decision",
              text: "Old decision",
              sourceLines: [1],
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
              id: "dec-2",
              type: "decision",
              text: "Second decision",
              sourceLines: [2],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
        {
          id: "m-3",
          date: "2026-11-15",
          title: "Meeting 3",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "dec-3",
              type: "decision",
              text: "Latest decision",
              sourceLines: [3, 4],
              firstSeenMeetingId: "m-3",
            }),
          ],
        },
      ],
    };

    const brief = buildBrief(series);
    expect(brief.asOfDate).toBe("2026-11-15");
    expect(brief.recentDecisions).toHaveLength(2);
    expect(brief.recentDecisions[0].id).toBe("dec-3");
    expect(brief.recentDecisions[1].id).toBe("dec-2");
  });

  it("includes openActions, overdue items before asOfDate, and flagsToResolve", () => {
    const series: Series = {
      id: "s-1",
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
              id: "act-overdue",
              type: "action",
              text: "Publish release checklist",
              owner: "Alice",
              dueDate: "2026-11-05",
              flags: [],
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "act-done",
              type: "action",
              text: "Done task",
              dueDate: "2026-11-02",
              status: "done",
              firstSeenMeetingId: "m-1",
            }),
          ],
        },
        {
          id: "m-2",
          date: "2026-11-10",
          title: "Meeting 2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "act-flagged",
              type: "action",
              text: "Update onboarding doc",
              owner: undefined,
              dueDate: undefined,
              flags: ["needs_owner", "no_due_date"],
              firstSeenMeetingId: "m-2",
            }),
            makeItem({
              id: "def-flagged",
              type: "deferred",
              text: "Pricing tiers",
              owner: undefined,
              flags: ["unclear"],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const brief = buildBrief(series);
    expect(brief.openActions.map((a) => a.id)).toEqual([
      "act-overdue",
      "act-flagged",
    ]);
    expect(brief.overdue.map((o) => o.id)).toEqual(["act-overdue"]);
    expect(brief.flagsToResolve.map((f) => f.id)).toEqual([
      "act-flagged",
      "def-flagged",
    ]);
    expect(brief.flagsToResolve[0].flagLabels).toEqual([
      "Needs owner",
      "No due date",
    ]);
    expect(brief.flagsToResolve[1].flagLabels).toEqual(["Unclear"]);
  });

  it("marks an action due 2026-11-07 as overdue when asOfDate is 2026-12-06", () => {
    const series: Series = {
      id: "s-1",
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
              id: "act-1",
              type: "action",
              text: "Update the billing guide",
              owner: "Bob",
              dueDate: "2026-11-07",
              firstSeenMeetingId: "m-1",
            }),
          ],
        },
      ],
    };

    const brief = buildBrief(series, "2026-12-06");
    expect(brief.asOfDate).toBe("2026-12-06");
    expect(brief.overdue.map((item) => item.id)).toEqual(["act-1"]);
  });
});
