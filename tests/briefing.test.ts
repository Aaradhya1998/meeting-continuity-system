import { describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/series/[seriesId]/briefing/route";
import { requireAccess } from "../lib/auth";
import {
  buildGeminiPrompt,
  renderDeterministicBriefing,
  validateBriefingOutput,
} from "../lib/briefing";
import { buildBriefingFacts } from "../lib/briefing-facts";
import { generateGeminiText } from "../lib/llm";
import type { Item, Series } from "../lib/schema";

vi.mock("../lib/llm", () => ({
  generateGeminiText: vi.fn(),
  extractJson: vi.fn(),
}));

vi.mock("../lib/auth", () => ({
  requireAccess: vi.fn(),
  getSessionEmail: vi.fn(),
}));

const mockedGenerateGeminiText = vi.mocked(generateGeminiText);
const mockedRequireAccess = vi.mocked(requireAccess);

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    type: "action",
    text: "Update the onboarding guide",
    sourceLines: [1],
    linkStatus: "verified",
    flags: [],
    status: "open",
    firstSeenMeetingId: "m-1",
    ...overrides,
  };
}

function makeSampleSeries(withFlags = true): Series {
  return {
    id: "series-1",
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
            id: "dec-old",
            type: "decision",
            text: "Move to three-week sprints.",
            supersededBy: "dec-new",
            supersededMeetingId: "m-2",
            firstSeenMeetingId: "m-1",
          }),
          makeItem({
            id: "act-1",
            type: "action",
            text: "Update onboarding doc.",
            owner: undefined,
            dueDate: undefined,
            flags: withFlags ? ["needs_owner", "no_due_date"] : [],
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
            id: "dec-new",
            type: "decision",
            text: "Go back to two-week sprints.",
            firstSeenMeetingId: "m-2",
          }),
        ],
      },
    ],
  };
}

describe("buildBriefingFacts", () => {
  it("includes only stored values and separates superseded decisions", () => {
    const facts = buildBriefingFacts(makeSampleSeries(true));

    expect(facts.seriesName).toBe("Product Weekly");
    expect(facts.meetingCount).toBe(2);
    expect(facts.latestMeeting).toEqual({
      title: "Meeting 2",
      date: "2026-11-10",
    });

    expect(facts.decisions).toHaveLength(1);
    expect(facts.decisions[0].text).toBe("Go back to two-week sprints.");

    expect(facts.supersededDecisions).toHaveLength(1);
    expect(facts.supersededDecisions[0]).toEqual({
      text: "Move to three-week sprints.",
      meetingTitle: "Meeting 1",
      supersededByText: "Go back to two-week sprints.",
      supersededByMeetingTitle: "Meeting 2",
    });

    expect(facts.openItems).toHaveLength(1);
    expect(facts.openItems[0].owner).toBeNull();
    expect(facts.flagsToReview).toBe(1);
  });

  it("moves unconfirmed reversal earlier decisions to supersededDecisions via findReversals", () => {
    const series: Series = {
      id: "s-rev",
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
              id: "d-1",
              type: "decision",
              text: "Move to three-week sprints starting November 10th.",
              firstSeenMeetingId: "m-1",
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
              id: "d-2",
              type: "decision",
              text: "Switch to two-week sprints starting November 17th.",
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const facts = buildBriefingFacts(series);
    expect(facts.decisions).toHaveLength(1);
    expect(facts.decisions[0].text).toBe(
      "Switch to two-week sprints starting November 17th."
    );
    expect(facts.supersededDecisions).toHaveLength(1);
    expect(facts.supersededDecisions[0].text).toBe(
      "Move to three-week sprints starting November 10th."
    );

    const rendered = renderDeterministicBriefing(facts);
    expect(rendered).toContain("Superseded decisions:");
    expect(rendered).not.toContain("No earlier decisions have been superseded.");
  });

  it("lists repeated decisions once with restatedCount and groups duplicate open items by owner", () => {
    const series: Series = {
      id: "s-rep",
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
              id: "d-1",
              type: "decision",
              text: "Hold pricing changes until survey results are in.",
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "a-1",
              type: "action",
              text: "Update the onboarding doc.",
              owner: "Aisha",
              firstSeenMeetingId: "m-1",
            }),
            makeItem({
              id: "a-diff",
              type: "action",
              text: "Update the onboarding doc.",
              owner: "Dev",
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
              id: "d-2",
              type: "decision",
              text: "Hold pricing changes until the survey results are in.",
              firstSeenMeetingId: "m-2",
            }),
            makeItem({
              id: "a-2",
              type: "action",
              text: "Aisha will update the onboarding doc.",
              owner: "Aisha",
              firstSeenMeetingId: "m-2",
            }),
          ],
        },
      ],
    };

    const facts = buildBriefingFacts(series);
    expect(facts.decisions).toHaveLength(1);
    expect(facts.decisions[0].restatedCount).toBe(2);

    // Aisha's two items merge into 1 (with meetingCount 2); Dev's stays separate.
    expect(facts.openItems).toHaveLength(2);
    const aishaItem = facts.openItems.find((i) => i.owner === "Aisha");
    expect(aishaItem?.meetingCount).toBe(2);
    expect(aishaItem?.ageDays).toBe(7);

    const rendered = renderDeterministicBriefing(facts);
    expect(rendered).toContain("restated in 2 meetings");
    expect(rendered).toContain("in 2 meetings");
  });
});

describe("renderDeterministicBriefing", () => {
  it("renders 4 to 6 plain-prose paragraphs, shows no owner, and omits flags when 0", () => {
    const factsWithFlags = buildBriefingFacts(makeSampleSeries(true));
    const textWithFlags = renderDeterministicBriefing(factsWithFlags);
    const parasWithFlags = textWithFlags.split("\n\n");

    expect(parasWithFlags.length).toBeGreaterThanOrEqual(4);
    expect(parasWithFlags.length).toBeLessThanOrEqual(6);
    expect(textWithFlags).toContain("no owner");
    expect(textWithFlags).toContain("flags to review");
    expect(textWithFlags).not.toMatch(/^#{1,6}\s/m);
    expect(textWithFlags).not.toMatch(/[*`]/);
    expect(textWithFlags).not.toMatch(/^\s*[-*•]\s+/m);

    const factsNoFlags = buildBriefingFacts(makeSampleSeries(false));
    const textNoFlags = renderDeterministicBriefing(factsNoFlags);
    const parasNoFlags = textNoFlags.split("\n\n");

    expect(parasNoFlags.length).toBeGreaterThanOrEqual(4);
    expect(parasNoFlags.length).toBeLessThanOrEqual(6);
    expect(textNoFlags).not.toContain("flags to review");
  });
});

describe("validateBriefingOutput", () => {
  it("rejects bullets, markdown headings, HTML tags, and invented ISO dates; accepts clean prose", () => {
    const facts = buildBriefingFacts(makeSampleSeries(true));

    expect(validateBriefingOutput("- Open item one", facts).ok).toBe(false);
    expect(validateBriefingOutput("# Briefing", facts).ok).toBe(false);
    expect(validateBriefingOutput("<p>Briefing</p>", facts).ok).toBe(false);
    expect(
      validateBriefingOutput(
        "The Product Weekly series met on 2099-01-01.",
        facts
      ).ok
    ).toBe(false);

    const clean = renderDeterministicBriefing(facts);
    expect(validateBriefingOutput(clean, facts).ok).toBe(true);
    expect(buildGeminiPrompt(facts)).toContain("Product Weekly");
  });
});

describe("GET /api/series/[seriesId]/briefing", () => {
  it("falls back to deterministic briefing when generateGeminiText returns an error", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "organizer@example.com",
      role: "organizer",
      series: makeSampleSeries(true),
    });
    mockedGenerateGeminiText.mockResolvedValueOnce({
      ok: false,
      error: "Rate limited, try again shortly.",
    });

    const request = new Request(
      "http://localhost:3000/api/series/series-1/briefing?mode=ai"
    );
    const response = await GET(request, {
      params: Promise.resolve({ seriesId: "series-1" }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      briefing: string;
      source: string;
      fallbackReason?: string;
    };
    expect(body.source).toBe("deterministic");
    expect(body.fallbackReason).toBe("llm_unavailable");
    expect(body.briefing).toContain("Product Weekly");
  });

  it("returns deterministic briefing with ai_not_permitted and skips Gemini for viewer on mode=ai", async () => {
    mockedGenerateGeminiText.mockReset();
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "viewer@example.com",
      role: "viewer",
      series: makeSampleSeries(true),
    });

    const request = new Request(
      "http://localhost:3000/api/series/series-1/briefing?mode=ai"
    );
    const response = await GET(request, {
      params: Promise.resolve({ seriesId: "series-1" }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      briefing: string;
      source: string;
      fallbackReason?: string;
    };
    expect(body.source).toBe("deterministic");
    expect(body.fallbackReason).toBe("ai_not_permitted");
    expect(body.briefing).toContain("Product Weekly");
    expect(mockedGenerateGeminiText).not.toHaveBeenCalled();
  });
});
