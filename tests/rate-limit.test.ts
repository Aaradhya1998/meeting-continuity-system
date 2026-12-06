import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getBriefing } from "../app/api/series/[seriesId]/briefing/route";
import { POST as postExtract } from "../app/api/series/[seriesId]/meetings/[meetingId]/extract/route";
import { requireAccess } from "../lib/auth";
import {
  BRIEFING_RATE_LIMIT_MAX,
  EXTRACT_RATE_LIMIT_MAX,
} from "../lib/constants";
import { extractMeeting } from "../lib/extract-service";
import { generateGeminiText } from "../lib/llm";
import { checkRateLimit, resetRateLimitStore } from "../lib/rate-limit";
import type { Series } from "../lib/schema";

vi.mock("../lib/auth", () => ({
  requireAccess: vi.fn(),
  requireTeamAccess: vi.fn(),
}));

vi.mock("../lib/extract-service", () => ({
  extractMeeting: vi.fn(),
}));

vi.mock("../lib/llm", () => ({
  generateGeminiText: vi.fn(),
  extractJson: vi.fn(),
}));

const mockedRequireAccess = vi.mocked(requireAccess);
const mockedExtractMeeting = vi.mocked(extractMeeting);
const mockedGenerateGeminiText = vi.mocked(generateGeminiText);

function makeSeries(): Series {
  return {
    id: "series-1",
    name: "Product Weekly",
    meetings: [
      {
        id: "meeting-1",
        date: "2026-11-05",
        title: "Kickoff",
        transcriptLines: [{ line: 1, text: "Alice: Ship it." }],
        status: "extracted",
        items: [],
      },
    ],
  };
}

describe("rate limiter", () => {
  beforeEach(() => {
    resetRateLimitStore();
    mockedRequireAccess.mockReset();
    mockedExtractMeeting.mockReset();
    mockedGenerateGeminiText.mockReset();
  });

  it("enforces limit, resets after window, and isolates different keys", () => {
    const start = 1_000_000;
    expect(checkRateLimit("key-a", 2, 60_000, start)).toEqual({ ok: true });
    expect(checkRateLimit("key-a", 2, 60_000, start + 1_000)).toEqual({
      ok: true,
    });

    const blocked = checkRateLimit("key-a", 2, 60_000, start + 10_000);
    expect(blocked).toEqual({ ok: false, retryAfterSeconds: 50 });

    // Different key is unaffected.
    expect(checkRateLimit("key-b", 2, 60_000, start + 10_000)).toEqual({
      ok: true,
    });

    // Window resets after expiry.
    expect(checkRateLimit("key-a", 2, 60_000, start + 60_000)).toEqual({
      ok: true,
    });
  });

  it("returns 429 with Retry-After on extract route after exceeding limit", async () => {
    const series = makeSeries();
    mockedRequireAccess.mockResolvedValue({
      ok: true,
      email: "secretary@example.com",
      role: "secretary",
      series,
    });
    mockedExtractMeeting.mockResolvedValue({
      ok: true,
      value: series.meetings[0],
    });

    for (let i = 0; i < EXTRACT_RATE_LIMIT_MAX; i += 1) {
      const res = await postExtract(
        new Request(
          "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
          { method: "POST", body: JSON.stringify({}) }
        ),
        { params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }) }
      );
      expect(res.status).toBe(200);
    }

    const blockedRes = await postExtract(
      new Request(
        "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
        { method: "POST", body: JSON.stringify({}) }
      ),
      { params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }) }
    );
    expect(blockedRes.status).toBe(429);
    expect(Number(blockedRes.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = (await blockedRes.json()) as { error: string };
    expect(body.error).toContain("Too many");
    expect(body.error).not.toContain("secretary@example.com");
  });

  it("returns 429 with Retry-After on AI briefing route after exceeding limit", async () => {
    const series = makeSeries();
    mockedRequireAccess.mockResolvedValue({
      ok: true,
      email: "organizer@example.com",
      role: "organizer",
      series,
    });
    mockedGenerateGeminiText.mockResolvedValue({
      ok: false,
      error: "unavailable",
    });

    for (let i = 0; i < BRIEFING_RATE_LIMIT_MAX; i += 1) {
      const res = await getBriefing(
        new Request("http://localhost:3000/api/series/series-1/briefing?mode=ai"),
        { params: Promise.resolve({ seriesId: "series-1" }) }
      );
      expect(res.status).toBe(200);
    }

    const blockedRes = await getBriefing(
      new Request("http://localhost:3000/api/series/series-1/briefing?mode=ai"),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(blockedRes.status).toBe(429);
    expect(Number(blockedRes.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = (await blockedRes.json()) as { error: string };
    expect(body.error).toContain("Too many");
    expect(body.error).not.toContain("organizer@example.com");
  });
});
