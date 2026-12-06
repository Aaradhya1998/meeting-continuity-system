import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as patchItem } from "../app/api/series/[seriesId]/items/[itemId]/route";
import { PUT as putTranscript } from "../app/api/series/[seriesId]/meetings/[meetingId]/transcript/route";
import { requireAccess } from "../lib/auth";
import type { Series } from "../lib/schema";
import { saveSeries } from "../lib/store";
import { getSeries, saveSeries as saveJsonSeries } from "../lib/store-json";

vi.mock("../lib/auth", () => ({
  requireAccess: vi.fn(),
  requireTeamAccess: vi.fn(),
}));

vi.mock("../lib/store", () => ({
  saveSeries: vi.fn(),
}));

const mockedRequireAccess = vi.mocked(requireAccess);
const mockedSaveSeries = vi.mocked(saveSeries);

describe("optimistic concurrency on saves", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "mce-concurrency-"));
    mockedRequireAccess.mockReset();
    mockedSaveSeries.mockReset();
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("saves when updatedAt matches and returns CONFLICT without overwriting when stale", async () => {
    const initial = await saveJsonSeries(
      {
        id: "s-1",
        name: "Product Weekly",
        updatedAt: "2026-12-06T10:00:00.000Z",
        meetings: [
          {
            id: "m-1",
            date: "2026-11-05",
            title: "Kickoff",
            transcriptLines: [],
            items: [],
            status: "not_extracted",
          },
        ],
      },
      tempDir
    );
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    const firstUpdatedAt = initial.value.updatedAt;
    expect(firstUpdatedAt).toBeDefined();

    // Matching updatedAt succeeds.
    const nextSave = await saveJsonSeries(
      { ...initial.value, name: "Product Weekly v2" },
      tempDir,
      firstUpdatedAt
    );
    expect(nextSave.ok).toBe(true);

    // Stale updatedAt fails with CONFLICT and does not overwrite.
    const staleSave = await saveJsonSeries(
      { ...initial.value, name: "Stale Overwrite" },
      tempDir,
      "2020-01-01T00:00:00.000Z"
    );
    expect(staleSave.ok).toBe(false);
    if (!staleSave.ok) {
      expect(staleSave.error.code).toBe("CONFLICT");
    }

    const loaded = await getSeries("s-1", tempDir);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.value.name).toBe("Product Weekly v2");
    }
  });

  it("returns 409 without stack trace on stale transcript or item update", async () => {
    const series: Series = {
      id: "s-1",
      name: "Product Weekly",
      updatedAt: "2026-12-06T12:00:00.000Z",
      meetings: [
        {
          id: "m-1",
          date: "2026-11-05",
          title: "Kickoff",
          updatedAt: "2026-12-06T12:00:00.000Z",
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
              firstSeenMeetingId: "m-1",
            },
          ],
        },
      ],
    };

    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "secretary@example.com",
      role: "secretary",
      series,
    });
    const transcriptRes = await putTranscript(
      new Request(
        "http://localhost:3000/api/series/s-1/meetings/m-1/transcript",
        {
          method: "PUT",
          body: JSON.stringify({
            text: "Alice: Ship it.",
            updatedAt: "2026-12-06T11:00:00.000Z",
          }),
        }
      ),
      { params: Promise.resolve({ seriesId: "s-1", meetingId: "m-1" }) }
    );
    expect(transcriptRes.status).toBe(409);
    const transcriptText = await transcriptRes.text();
    expect(transcriptText).toContain("changed by someone else");
    expect(transcriptText).not.toContain("stack");
    expect(mockedSaveSeries).not.toHaveBeenCalled();

    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "member@example.com",
      role: "member",
      series,
    });
    mockedSaveSeries.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "CONFLICT",
        message: "This was changed by someone else. Reload to see the latest version.",
      },
    });
    const itemRes = await patchItem(
      new Request("http://localhost:3000/api/series/s-1/items/item-1", {
        method: "PATCH",
        body: JSON.stringify({
          status: "done",
          updatedAt: "2026-12-06T11:00:00.000Z",
        }),
      }),
      { params: Promise.resolve({ seriesId: "s-1", itemId: "item-1" }) }
    );
    expect(itemRes.status).toBe(409);
    const itemText = await itemRes.text();
    expect(itemText).toContain("changed by someone else");
    expect(itemText).not.toContain("stack");
  });
});
