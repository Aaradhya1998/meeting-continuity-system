import { describe, expect, it } from "vitest";
import {
  applyReconciliation,
  findReversals,
  findSuggestedClosures,
} from "../lib/reconcile";
import { ItemSchema, type Item, type Series } from "../lib/schema";

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    type: "decision",
    text: "Move to three-week sprints starting November 10th.",
    sourceLines: [1],
    linkStatus: "verified",
    flags: [],
    status: "open",
    firstSeenMeetingId: "m-1",
    ...overrides,
  };
}

describe("findReversals", () => {
  it("finds opposing decisions across meetings and ignores same-meeting decisions", () => {
    const series: Series = {
      id: "s-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-03",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "dec-1",
              text: "Move to three-week sprints.",
              sourceLines: [11],
            }),
            makeItem({
              id: "dec-same-meeting",
              text: "Go back to two-week sprints.",
              sourceLines: [15],
            }),
          ],
        },
        {
          id: "m-2",
          date: "2026-11-17",
          title: "Meeting 3",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "dec-3",
              text: "Go back to two-week sprints.",
              sourceLines: [8],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const result = findReversals(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(1);
    expect(result.value[0].earlierItemId).toBe("dec-1");
    expect(result.value[0].laterItemId).toBe("dec-3");
  });

  it("detects sprint-length reversals across meetings and ignores repeated pricing decisions", () => {
    const series: Series = {
      id: "s-reconcile",
      name: "Reconcile Test",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-03",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "m1-sprint",
              text: "Move to three-week sprints starting November 10th.",
              sourceLines: [11],
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "m1-pricing",
              text: "Hold pricing changes until survey results are in.",
              sourceLines: [19],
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
              id: "m2-sprint",
              text: "Sprint length will be two weeks starting November 17th",
              sourceLines: [9],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
        {
          id: "m-3",
          date: "2026-11-17",
          title: "Meeting 3",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "m3-sprint",
              text: "Switch to two\u2011week sprints starting November 17th.",
              sourceLines: [8],
              firstSeenMeetingId: "m-3",
            }),
            makeItem({
              id: "m3-pricing",
              text: "Hold pricing changes until the survey closes on the 20th.",
              sourceLines: [14],
              firstSeenMeetingId: "m-3",
            }),
          ],
        },
      ],
    };

    const result = findReversals(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const pairs = result.value.map((r) => `${r.earlierItemId}->${r.laterItemId}`);
    expect(pairs).toContain("m1-sprint->m2-sprint");
    expect(pairs).toContain("m1-sprint->m3-sprint");
    expect(pairs).not.toContain("m1-pricing->m3-pricing");
    expect(pairs).not.toContain("m2-sprint->m3-sprint");
    expect(result.value).toHaveLength(2);
  });

  it("detects weekday and time-of-day deploy window reversal across meetings", () => {
    const series: Series = {
      id: "s-tech",
      name: "Tech Test",
      meetings: [
        {
          id: "tech-1",
          date: "2026-11-05",
          title: "Tech-1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "deploy-tue",
              text: "Move the deploy window to Tuesday mornings starting next week",
              sourceLines: [5],
              firstSeenMeetingId: "tech-1",
            }),
          ],
        },
        {
          id: "tech-2",
          date: "2026-11-12",
          title: "Tech-2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "deploy-thu",
              text: "The deploy window will be Thursday evenings instead of Tuesday mornings.",
              sourceLines: [7],
              firstSeenMeetingId: "tech-2",
            }),
          ],
        },
      ],
    };

    const result = findReversals(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(1);
    expect(result.value[0].earlierItemId).toBe("deploy-tue");
    expect(result.value[0].laterItemId).toBe("deploy-thu");
  });

  it("ignores repeated deploy window decision with same weekday and time of day", () => {
    const series: Series = {
      id: "s-tech-repeat",
      name: "Tech Test Repeat",
      meetings: [
        {
          id: "tech-1",
          date: "2026-11-05",
          title: "Tech-1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "deploy-1",
              text: "Move the deploy window to Tuesday mornings",
              sourceLines: [5],
              firstSeenMeetingId: "tech-1",
            }),
          ],
        },
        {
          id: "tech-2",
          date: "2026-11-12",
          title: "Tech-2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "deploy-2",
              text: "Move the deploy window to Tuesday mornings",
              sourceLines: [7],
              firstSeenMeetingId: "tech-2",
            }),
          ],
        },
      ],
    };

    const result = findReversals(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(0);
  });

  it("ignores opposing word when both decisions state the same value tokens", () => {
    const series: Series = {
      id: "s-same-value-revert",
      name: "Same Value Revert",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-03",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "sprint-1",
              text: "Sprint length will be two weeks starting November 17th",
              sourceLines: [5],
              firstSeenMeetingId: "m-1",
            }),
          ],
        },
        {
          id: "m-2",
          date: "2026-11-17",
          title: "Meeting 2",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "sprint-2",
              text: "Revert to two-week sprints starting November 17th.",
              sourceLines: [8],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const result = findReversals(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(0);
  });
});

describe("findSuggestedClosures", () => {
  it("matches completion phrase with same owner and rejects different owner", () => {
    const series: Series = {
      id: "s-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-03",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "act-priya",
              type: "action",
              text: "Send full vendor comparison",
              owner: "Priya",
              sourceLines: [6],
            }),
            makeItem({
              id: "act-other",
              type: "action",
              text: "Send full vendor comparison",
              owner: "Marcus",
              sourceLines: [7],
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
              id: "act-done-priya",
              type: "action",
              text: "I sent the vendor comparison",
              owner: "Priya",
              sourceLines: [4],
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const result = findSuggestedClosures(series);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(1);
    expect(result.value[0].itemId).toBe("act-priya");
    expect(result.value[0].byItemId).toBe("act-done-priya");
  });
});

describe("applyReconciliation", () => {
  it("applies only the selected change and leaves other items unchanged", () => {
    const series: Series = {
      id: "s-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-03",
          title: "Meeting 1",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({ id: "dec-1", text: "Move to three-week sprints." }),
            makeItem({
              id: "act-1",
              type: "action",
              text: "Send full vendor comparison",
              owner: "Priya",
              status: "open",
            }),
          ],
        },
        {
          id: "m-2",
          date: "2026-11-17",
          title: "Meeting 3",
          transcriptLines: [],
          status: "extracted",
          items: [
            makeItem({
              id: "dec-3",
              text: "Go back to two-week sprints.",
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const applied = applyReconciliation(series, {
      kind: "reversal",
      itemId: "dec-1",
      byItemId: "dec-3",
    });
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;

    expect(applied.value.meetings[0].items[0].supersededBy).toBe("dec-3");
    expect(applied.value.meetings[0].items[0].supersededMeetingId).toBe("m-2");
    expect(applied.value.meetings[0].items[1].status).toBe("open");
    expect(applied.value.meetings[0].items[1].suggestedDoneBy).toBeUndefined();
  });
});

describe("schema backward compatibility", () => {
  it("parses items without the new optional reconciliation fields", () => {
    const parsed = ItemSchema.safeParse({
      id: "item-legacy",
      type: "decision",
      text: "Use TypeScript everywhere",
      sourceLines: [1],
      linkStatus: "verified",
      flags: [],
      status: "open",
      firstSeenMeetingId: "m-1",
    });

    expect(parsed.success).toBe(true);
  });
});
