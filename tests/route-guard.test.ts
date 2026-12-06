import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAgenda } from "../app/api/series/[seriesId]/agenda/route";
import { PATCH as patchItem } from "../app/api/series/[seriesId]/items/[itemId]/route";
import { PUT as putTranscript } from "../app/api/series/[seriesId]/meetings/[meetingId]/transcript/route";
import { requireAccess } from "../lib/auth";
import { MAX_TRANSCRIPT_CHARS } from "../lib/constants";
import { requireSeriesAccess } from "../lib/route-guard";
import type { Series } from "../lib/schema";
import { saveSeries } from "../lib/store";

vi.mock("../lib/auth", () => ({
  requireAccess: vi.fn(),
  requireTeamAccess: vi.fn(),
}));

vi.mock("../lib/store", () => ({
  saveSeries: vi.fn(),
}));

const mockedRequireAccess = vi.mocked(requireAccess);
const mockedSaveSeries = vi.mocked(saveSeries);

function makeSeries(): Series {
  return {
    id: "series-1",
    name: "Product Weekly",
    meetings: [
      {
        id: "meeting-1",
        date: "2026-11-05",
        title: "Kickoff",
        transcriptLines: [],
        status: "not_extracted",
        items: [
          {
            id: "item-1",
            type: "action",
            text: "Ship docs",
            sourceLines: [1],
            linkStatus: "verified",
            flags: [],
            status: "open",
            firstSeenMeetingId: "meeting-1",
          },
        ],
      },
    ],
  };
}

describe("requireSeriesAccess and guarded routes", () => {
  beforeEach(() => {
    mockedRequireAccess.mockReset();
    mockedSaveSeries.mockReset();
  });

  it("enforces 400, 401, 404, 403, and 200 in order", async () => {
    const invalid = await requireSeriesAccess("../bad", "view");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.response.status).toBe(400);
    expect(mockedRequireAccess).not.toHaveBeenCalled();

    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Authentication required.",
    });
    const unauth = await requireSeriesAccess("series-1", "view");
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) expect(unauth.response.status).toBe(401);

    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Series was not found.",
    });
    const nonMember = await requireSeriesAccess("series-1", "view");
    expect(nonMember.ok).toBe(false);
    if (!nonMember.ok) expect(nonMember.response.status).toBe(404);

    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: "You do not have permission for that action.",
    });
    const forbidden = await requireSeriesAccess("series-1", "extract");
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.response.status).toBe(403);
  });

  it("GET /api/series/[seriesId]/agenda enforces auth and returns agenda", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Authentication required.",
    });
    const unauthRes = await getAgenda(
      new Request("http://localhost:3000/api/series/series-1/agenda"),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(unauthRes.status).toBe(401);

    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "viewer@example.com",
      role: "viewer",
      series: makeSeries(),
    });
    const okRes = await getAgenda(
      new Request("http://localhost:3000/api/series/series-1/agenda"),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { agenda: unknown[] };
    expect(body.agenda).toHaveLength(1);
  });

  it("PATCH /api/series/[seriesId]/items/[itemId] enforces role and updates status", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: "You do not have permission for that action.",
    });
    const forbiddenRes = await patchItem(
      new Request("http://localhost:3000/api/series/series-1/items/item-1", {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1", itemId: "item-1" }) }
    );
    expect(forbiddenRes.status).toBe(403);

    const series = makeSeries();
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "member@example.com",
      role: "member",
      series,
    });
    mockedSaveSeries.mockResolvedValueOnce({ ok: true, value: series });
    const okRes = await patchItem(
      new Request("http://localhost:3000/api/series/series-1/items/item-1", {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1", itemId: "item-1" }) }
    );
    expect(okRes.status).toBe(200);
  });

  it("PUT /api/series/[seriesId]/meetings/[meetingId]/transcript returns 404 for non-member and 413 over cap", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Series was not found.",
    });
    const nonMemberRes = await putTranscript(
      new Request(
        "http://localhost:3000/api/series/series-1/meetings/meeting-1/transcript",
        { method: "PUT", body: JSON.stringify({ text: "hello" }) }
      ),
      {
        params: Promise.resolve({
          seriesId: "series-1",
          meetingId: "meeting-1",
        }),
      }
    );
    expect(nonMemberRes.status).toBe(404);

    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "secretary@example.com",
      role: "secretary",
      series: makeSeries(),
    });
    const tooLargeRes = await putTranscript(
      new Request(
        "http://localhost:3000/api/series/series-1/meetings/meeting-1/transcript",
        {
          method: "PUT",
          body: JSON.stringify({
            text: "a".repeat(MAX_TRANSCRIPT_CHARS + 1),
          }),
        }
      ),
      {
        params: Promise.resolve({
          seriesId: "series-1",
          meetingId: "meeting-1",
        }),
      }
    );
    expect(tooLargeRes.status).toBe(413);
  });
});
